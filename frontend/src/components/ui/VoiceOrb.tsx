import React from 'react';

export type OrbState = 'idle' | 'listening' | 'speaking';

interface VoiceOrbProps {
  size?: number;
  state?: OrbState;
  className?: string;
  label?: string;
}

/** The QwickCall brand motif: a layered gradient orb that breathes, listens and speaks. */
export const VoiceOrb: React.FC<VoiceOrbProps> = ({ size = 160, state = 'idle', className = '', label }) => (
  <span
    className={`qc-orb ${state} ${className}`}
    style={{ width: size, height: size }}
    role="img"
    aria-label={label || `Voice agent ${state}`}
  >
    <i className="l4" />
    <i className="l1" />
    <i className="l2" />
    <i className="l3" />
  </span>
);
