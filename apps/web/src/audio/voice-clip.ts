export interface VoiceClipRef {
  group: string;
  variantIndex: number;
}

export function voiceClipFile(group: string, variantIndex: number): string {
  const index = String(variantIndex).padStart(2, '0');
  return `${group.replaceAll('.', '-')}-${index}.m4a`;
}
