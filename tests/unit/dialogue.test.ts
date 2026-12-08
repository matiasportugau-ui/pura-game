import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DIALOGUE_GROUP_IDS,
  LOCALE_CODES,
  type DialogueGroupId,
  type LocaleCode
} from '../../packages/shared/src/types.ts';
import { CRITICAL_DIALOGUE_GROUPS, DynamicDialogueEngine } from '../../packages/dialogue/src/index.ts';

interface DialogueFile {
  locale: LocaleCode;
  version: string;
  groups: Record<DialogueGroupId, string[]>;
}

function loadDialogueFile(locale: LocaleCode): DialogueFile {
  const filePath = path.join(process.cwd(), `content/i18n/dialogue/${locale}.json`);
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as DialogueFile;
}

test('A04: All 27 dialogue groups in all 9 locales have 3-6 variants and es-UY streak.10 includes signature phrase', () => {
  assert.equal(DIALOGUE_GROUP_IDS.length, 27);
  for (const locale of LOCALE_CODES) {
    const file = loadDialogueFile(locale);
    assert.equal(file.locale, locale);
    for (const group of DIALOGUE_GROUP_IDS) {
      const variants = file.groups[group];
      assert.ok(Array.isArray(variants), `Missing group ${group} in ${locale}`);
      assert.ok(
        variants.length >= 3 && variants.length <= 6,
        `Group ${group} in ${locale} must have 3-6 variants (got ${variants.length})`
      );
    }
  }

  const esFile = loadDialogueFile('es-UY');
  assert.ok(
    esFile.groups['streak.10'].includes('¡Farmeando aura a lo grande!'),
    'streak.10 in es-UY must contain «¡Farmeando aura a lo grande!»'
  );
});

test('A04: Shuffle bag exhausts cycle before repeating, prevents boundary repeats, and supports multiple seeds', () => {
  const esBank = loadDialogueFile('es-UY').groups;
  const firstSelectionsBySeed = new Set<number>();

  for (let seed = 1; seed <= 12; seed += 1) {
    const engine = new DynamicDialogueEngine(esBank, { seed: seed * 131 });
    const first = engine.trigger('streak.10', 100);
    assert.ok(first);
    firstSelectionsBySeed.add(first.variantIndex);
  }
  assert.ok(firstSelectionsBySeed.size > 1, 'Different seeds must vary starting dialogue index');

  // Stress test every group over 300 draws: full cycle exhaustion & zero immediate cycle-boundary repeats
  const engine = new DynamicDialogueEngine(esBank, {
    seed: 98765,
    ordinaryCooldownTicks: 0,
    groupCooldownTicks: 0
  });

  let monotonicTick = 0;
  for (const group of DIALOGUE_GROUP_IDS) {
    const size = esBank[group].length;
    let prevIndex = -1;
    let cycleSeen = new Set<number>();

    for (let i = 0; i < 300; i += 1) {
      monotonicTick += 1000;
      const sel = engine.trigger(group, monotonicTick);
      assert.ok(sel);
      assert.notEqual(sel.variantIndex, prevIndex, `Immediate repeat in ${group} at draw ${i}`);
      if (cycleSeen.size === size) {
        cycleSeen = new Set<number>();
      }
      assert.equal(
        cycleSeen.has(sel.variantIndex),
        false,
        `Repeated index ${sel.variantIndex} before cycle exhausted in ${group}`
      );
      cycleSeen.add(sel.variantIndex);
      prevIndex = sel.variantIndex;
    }
  }
});

test('A04: Cooldown suppresses rapid ordinary lines while critical groups bypass cooldown', () => {
  const esBank = loadDialogueFile('es-UY').groups;
  const engine = new DynamicDialogueEngine(esBank, {
    seed: 77,
    ordinaryCooldownTicks: 120,
    groupCooldownTicks: 300
  });

  const firstOrd = engine.trigger('capture.correct', 100);
  assert.ok(firstOrd);
  const suppressedOrd = engine.trigger('avoid.gluten', 150);
  assert.equal(suppressedOrd, null, 'Ordinary dialogue within 120 ticks must be suppressed');

  // Critical group must bypass cooldown even 10 ticks later
  assert.ok(CRITICAL_DIALOGUE_GROUPS.has('streak.10'));
  const critical = engine.trigger('streak.10', 110);
  assert.ok(critical, 'Critical alert must never be dropped by ordinary cooldown');
});
