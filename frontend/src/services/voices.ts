/** Voice engines and the voices each one offers, for the agent settings. The engine is not stored on the server:
 *  it is worked out from the saved voice id (Edge voices end in "Neural", Sarvam's start with "bulbul:", and so on). */
export type VoiceEngine = 'edgetts' | 'sarvam' | 'deepgram' | 'elevenlabs';

export const VOICE_ENGINES: { id: VoiceEngine; label: string }[] = [
  { id: 'edgetts', label: 'Microsoft Edge TTS (Natural, free)' },
  { id: 'sarvam', label: 'Sarvam AI (Indian Native Bulbul:v3)' },
  { id: 'deepgram', label: 'Deepgram Aura (Sub-300ms English)' },
  { id: 'elevenlabs', label: 'ElevenLabs Multilingual' },
];

export const VOICES_BY_ENGINE: Record<VoiceEngine, { id: string; label: string }[]> = {
  edgetts: [
    { id: 'en-IN-NeerjaNeural', label: 'Neerja (Indian English, Female)' },
    { id: 'en-IN-NeerjaExpressiveNeural', label: 'Neerja Expressive (Indian English, Female)' },
    { id: 'en-IN-PrabhatNeural', label: 'Prabhat (Indian English, Male)' },
    { id: 'hi-IN-SwaraNeural', label: 'Swara (Hindi, Female)' },
    { id: 'hi-IN-MadhurNeural', label: 'Madhur (Hindi, Male)' },
    { id: 'en-US-AvaNeural', label: 'Ava (US English, Female)' },
    { id: 'en-US-AndrewNeural', label: 'Andrew (US English, Male)' },
  ],
  // Sarvam bulbul:v3 speakers (the ones Sarvam's API accepts)
  sarvam: [
    { id: 'bulbul:ritu', label: 'Ritu (Warm, Female)' },
    { id: 'bulbul:priya', label: 'Priya (Professional, Female)' },
    { id: 'bulbul:neha', label: 'Neha (Friendly, Female)' },
    { id: 'bulbul:kavya', label: 'Kavya (Bright, Female)' },
    { id: 'bulbul:shreya', label: 'Shreya (Calm, Female)' },
    { id: 'bulbul:aditya', label: 'Aditya (Confident, Male)' },
    { id: 'bulbul:rahul', label: 'Rahul (Friendly, Male)' },
    { id: 'bulbul:rohan', label: 'Rohan (Warm, Male)' },
    { id: 'bulbul:amit', label: 'Amit (Professional, Male)' },
    { id: 'bulbul:kabir', label: 'Kabir (Deep, Male)' },
  ],
  deepgram: [
    { id: 'aura-asteria-en', label: 'Asteria (Crisp English, Female)' },
    { id: 'aura-luna-en', label: 'Luna (Friendly English, Female)' },
    { id: 'aura-orion-en', label: 'Orion (Calm English, Male)' },
    { id: 'aura-arcas-en', label: 'Arcas (Natural English, Male)' },
  ],
  // Voices your ElevenLabs plan can use from the API (library voices need a paid plan)
  elevenlabs: [
    { id: 'Xb7hH8MSUJpSbSDYk0k2', label: 'Alice (Clear, Female)' },
  ],
};

/** Which engine a saved voice id belongs to. Unknown or "default" voices count as Edge, the development voice. */
export function engineOfVoice(voiceId?: string | null): VoiceEngine {
  const v = (voiceId || '').trim();
  if (!v || v === 'default' || /Neural$/.test(v)) return 'edgetts';
  if (v.startsWith('bulbul:')) return 'sarvam';
  if (v.startsWith('aura-')) return 'deepgram';
  if (VOICES_BY_ENGINE.elevenlabs.some((x) => x.id === v)) return 'elevenlabs';
  return 'edgetts';
}
