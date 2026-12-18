import React from 'react';
import { AGENT_DISPLAY_NAMES } from '../types';
import type { AgentKind, AgentState } from '../types';

interface WorkstationSceneProps {
  kind: AgentKind;
  state: AgentState;
  compact?: boolean;
}

export function BrandEmblem() {
  return (
    <svg
      className="aw-brand-emblem"
      viewBox="0 0 24 24"
      width="32"
      height="32"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" fill="#172344" />
      <rect x="2" y="2" width="20" height="2" fill="#46639e" />
      <rect x="2" y="20" width="20" height="2" fill="#090e1d" />
      <rect x="2" y="2" width="2" height="20" fill="#324a7d" />
      <rect x="20" y="2" width="2" height="20" fill="#0d152b" />
      <rect x="4" y="4" width="16" height="16" fill="#0e162e" />
      {/* Mini pixel starfield */}
      <rect x="6" y="6" width="2" height="2" fill="#ffd66b" />
      <rect x="16" y="6" width="2" height="2" fill="#89a7e0" />
      {/* Stylized pixel command visor */}
      <rect x="6" y="10" width="12" height="6" fill="#1f3159" />
      <rect x="8" y="12" width="3" height="2" fill="#3ef0be" />
      <rect x="13" y="12" width="3" height="2" fill="#3ef0be" />
      <rect x="8" y="17" width="8" height="1" fill="#ffb84d" />
    </svg>
  );
}

export function EmptyWorkshopIllustration() {
  return (
    <svg
      className="aw-empty-art"
      viewBox="0 0 120 72"
      width="180"
      height="108"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="120" height="72" fill="#101830" />
      <rect x="4" y="4" width="112" height="44" fill="#162140" />
      {/* Starry pixel window */}
      <rect x="42" y="10" width="36" height="22" fill="#2c3f6e" />
      <rect x="44" y="12" width="32" height="18" fill="#090f20" />
      <rect x="59" y="12" width="2" height="18" fill="#2c3f6e" />
      <rect x="44" y="20" width="32" height="2" fill="#2c3f6e" />
      <rect x="48" y="15" width="2" height="2" fill="#ffe28a" />
      <rect x="68" y="14" width="2" height="2" fill="#8bb4ff" />
      <rect x="70" y="24" width="2" height="2" fill="#ffffff" />
      <rect x="50" y="25" width="2" height="2" fill="#b388ff" />
      {/* Floor */}
      <rect x="4" y="48" width="112" height="20" fill="#1a2647" />
      <rect x="4" y="48" width="112" height="2" fill="#2b3d6d" />
      {/* Empty desk & dark monitor */}
      <rect x="36" y="42" width="48" height="6" fill="#465b88" />
      <rect x="40" y="48" width="4" height="14" fill="#2b3a5c" />
      <rect x="76" y="48" width="4" height="14" fill="#2b3a5c" />
      <rect x="50" y="28" width="20" height="12" fill="#253454" />
      <rect x="52" y="30" width="16" height="8" fill="#0b1222" />
      <rect x="58" y="40" width="4" height="2" fill="#3b4f78" />
      <rect x="55" y="33" width="2" height="2" fill="#3ef0be" className="aw-anim-blink" />
    </svg>
  );
}

function CharacterBody({ kind, state }: { kind: AgentKind; state: AgentState }) {
  const isWorking = state === 'working';
  const isWaiting = state === 'waiting';
  const isSleeping = state === 'sleeping';
  const isError = state === 'error';
  const isOffline = state === 'offline';

  const bodyClass = isWorking
    ? 'aw-anim-type'
    : isSleeping
      ? 'aw-anim-breathe'
      : isError
        ? 'aw-anim-shake'
        : '';

  if (kind === 'codex') {
    const eyeFill = isError ? '#ff5c72' : isOffline ? '#4a556e' : isWaiting ? '#ffb84d' : '#44f2c3';
    return (
      <g className={bodyClass}>
        {/* Antenna */}
        <rect x="33" y="12" width="2" height="6" fill="#7c98be" />
        <rect
          x="32"
          y="9"
          width="4"
          height="4"
          fill={isError ? '#ff5c72' : isOffline ? '#4e5870' : '#44f2c3'}
          className={isWorking ? 'aw-anim-blink' : undefined}
        />
        {/* Head outer & bevel */}
        <rect x="23" y="17" width="22" height="17" fill="#233352" />
        <rect x="25" y="18" width="18" height="15" fill="#6380a8" />
        <rect x="25" y="18" width="18" height="2" fill="#8fb0d9" />
        {/* Ear bolts */}
        <rect x="21" y="23" width="2" height="5" fill="#e5a94c" />
        <rect x="45" y="23" width="2" height="5" fill="#e5a94c" />
        {/* Visor */}
        <rect x="27" y="22" width="14" height="8" fill="#0d1729" />
        {isSleeping ? (
          <>
            <rect x="29" y="26" width="4" height="2" fill="#9a82e8" />
            <rect x="35" y="26" width="4" height="2" fill="#9a82e8" />
          </>
        ) : (
          <>
            <rect x="29" y="24" width="3" height="4" fill={eyeFill} />
            <rect x="36" y="24" width="3" height="4" fill={eyeFill} />
            {!isOffline && !isError && (
              <>
                <rect x="29" y="24" width="1" height="1" fill="#ffffff" />
                <rect x="36" y="24" width="1" height="1" fill="#ffffff" />
              </>
            )}
          </>
        )}
        {/* Neck & Engineer torso */}
        <rect x="31" y="34" width="6" height="2" fill="#3a4f75" />
        <rect x="23" y="36" width="22" height="12" fill="#2a3d61" />
        <rect x="25" y="36" width="18" height="10" fill="#3a527d" />
        {/* Engineer utility strap & chest lamp */}
        <rect x="27" y="36" width="3" height="10" fill="#d99a3d" />
        <rect x="38" y="36" width="3" height="10" fill="#d99a3d" />
        <rect x="32" y="39" width="4" height="3" fill={eyeFill} />
        {/* Arms */}
        {isWaiting ? (
          <>
            <rect x="17" y="21" width="4" height="15" fill="#6380a8" />
            <rect x="17" y="18" width="5" height="4" fill="#9ab7dc" />
            <rect x="45" y="38" width="4" height="9" fill="#6380a8" />
          </>
        ) : (
          <>
            <rect x="19" y="38" width="4" height="9" fill="#6380a8" />
            <rect
              x="44"
              y="38"
              width="6"
              height="7"
              fill="#7c98be"
              className={isWorking ? 'aw-anim-hand' : undefined}
            />
          </>
        )}
      </g>
    );
  }

  if (kind === 'agy') {
    const eyeFill = isError ? '#ff5c72' : isOffline ? '#525b70' : '#ffe27a';
    return (
      <g className={bodyClass}>
        {/* Rocket-mage pointed star hat */}
        <rect x="31" y="5" width="4" height="4" fill="#38327d" />
        <rect x="29" y="9" width="8" height="4" fill="#443d96" />
        <rect x="27" y="13" width="14" height="5" fill="#362f78" />
        {/* Star emblem on hat */}
        <rect x="33" y="12" width="2" height="4" fill="#ffd66b" />
        <rect x="32" y="13" width="4" height="2" fill="#ffd66b" />
        {/* Hat gold band & wide brim */}
        <rect x="25" y="18" width="18" height="2" fill="#f7c454" />
        <rect x="20" y="20" width="28" height="3" fill="#2a2461" />
        <rect x="22" y="20" width="24" height="2" fill="#4f48a8" />
        {/* Shadowed space-mage face */}
        <rect x="25" y="23" width="18" height="12" fill="#141333" />
        {isSleeping ? (
          <>
            <rect x="28" y="28" width="4" height="2" fill="#a78bfa" />
            <rect x="36" y="28" width="4" height="2" fill="#a78bfa" />
          </>
        ) : (
          <>
            <rect x="28" y="26" width="3" height="4" fill={eyeFill} />
            <rect x="37" y="26" width="3" height="4" fill={eyeFill} />
            {!isOffline && !isError && (
              <>
                <rect x="29" y="27" width="1" height="1" fill="#ffffff" />
                <rect x="38" y="27" width="1" height="1" fill="#ffffff" />
              </>
            )}
          </>
        )}
        {/* Rocket fins peeking behind cloak */}
        <rect x="17" y="38" width="4" height="8" fill="#e85d75" />
        <rect x="19" y="36" width="3" height="4" fill="#ff9e5e" />
        <rect x="47" y="38" width="4" height="8" fill="#e85d75" />
        {/* Starry space robe */}
        <rect x="22" y="35" width="24" height="13" fill="#2c2666" />
        <rect x="24" y="35" width="20" height="11" fill="#3f378f" />
        <rect x="32" y="36" width="4" height="10" fill="#5e54ba" />
        <rect x="27" y="40" width="2" height="2" fill="#ffd66b" />
        <rect x="40" y="38" width="2" height="2" fill="#6ee7ff" />
        {/* Arms */}
        {isWaiting ? (
          <>
            <rect x="16" y="21" width="4" height="15" fill="#4f48a8" />
            <rect x="16" y="18" width="5" height="4" fill="#ffd66b" />
          </>
        ) : (
          <rect
            x="43"
            y="38"
            width="6"
            height="6"
            fill="#6ee7ff"
            className={isWorking ? 'aw-anim-hand' : undefined}
          />
        )}
      </g>
    );
  }

  if (kind === 'kimi') {
    const eyeFill = isError ? '#ff5c72' : isOffline ? '#4a5366' : '#1b1733';
    return (
      <g className={bodyClass}>
        {/* Tall bunny ears (slightly tilted outward when sleeping) */}
        {isSleeping ? (
          <>
            <rect x="20" y="13" width="6" height="9" fill="#eef3ff" />
            <rect x="22" y="15" width="3" height="6" fill="#f5a6c6" />
            <rect x="42" y="13" width="6" height="9" fill="#eef3ff" />
            <rect x="43" y="15" width="3" height="6" fill="#f5a6c6" />
          </>
        ) : (
          <>
            <rect x="25" y="7" width="5" height="14" fill="#eef3ff" />
            <rect x="27" y="9" width="2" height="10" fill="#f5a6c6" />
            <rect x="38" y="7" width="5" height="14" fill="#eef3ff" />
            <rect x="39" y="9" width="2" height="10" fill="#f5a6c6" />
          </>
        )}
        {/* White rabbit head */}
        <rect x="23" y="19" width="22" height="16" fill="#cfd9f5" />
        <rect x="24" y="20" width="20" height="14" fill="#f5f7ff" />
        {/* Golden crescent forehead charm */}
        <rect x="33" y="21" width="3" height="2" fill="#ffd66b" />
        <rect x="32" y="22" width="2" height="2" fill="#ffd66b" />
        {/* Eyes & cute pink nose */}
        {isSleeping ? (
          <>
            <rect x="27" y="27" width="4" height="2" fill="#7c6ba8" />
            <rect x="37" y="27" width="4" height="2" fill="#7c6ba8" />
          </>
        ) : (
          <>
            <rect x="27" y="25" width="3" height="4" fill={eyeFill} />
            <rect x="38" y="25" width="3" height="4" fill={eyeFill} />
            {!isOffline && !isError && (
              <>
                <rect x="28" y="25" width="1" height="1" fill="#ffffff" />
                <rect x="39" y="25" width="1" height="1" fill="#ffffff" />
              </>
            )}
          </>
        )}
        <rect x="33" y="29" width="2" height="2" fill="#f58bb3" />
        <rect x="25" y="30" width="2" height="2" fill="#fad0e0" />
        <rect x="41" y="30" width="2" height="2" fill="#fad0e0" />
        {/* Cozy moon-purple cardigan */}
        <rect x="23" y="35" width="22" height="13" fill="#463775" />
        <rect x="25" y="35" width="18" height="11" fill="#5e4b96" />
        <rect x="30" y="35" width="8" height="4" fill="#f7e8c3" />
        <rect x="33" y="39" width="2" height="2" fill="#ffd66b" />
        {/* Arms */}
        {isWaiting ? (
          <>
            <rect x="17" y="21" width="4" height="15" fill="#f5f7ff" />
            <rect x="17" y="18" width="4" height="4" fill="#f5a6c6" />
          </>
        ) : (
          <rect
            x="43"
            y="38"
            width="6"
            height="6"
            fill="#f5f7ff"
            className={isWorking ? 'aw-anim-hand' : undefined}
          />
        )}
      </g>
    );
  }

  if (kind === 'grokbot') {
    const eyeFill = isError
      ? '#ff5c72'
      : isOffline
        ? '#3b4859'
        : isWaiting
          ? '#ffb84d'
          : '#39ff14';
    const accentFill = isError
      ? '#ff5c72'
      : isOffline
        ? '#33404f'
        : isSleeping
          ? '#8b74d6'
          : '#2ee65c';
    const dimAccentFill = isError
      ? '#8a2335'
      : isOffline
        ? '#202936'
        : isSleeping
          ? '#4b3d7a'
          : '#157532';
    const glintFill = isWaiting ? '#fff0c2' : '#d6ffc2';

    return (
      <g className={bodyClass}>
        {/* Dual angled rogue blade-horns with neon tips */}
        <rect x="20" y="11" width="3" height="4" fill="#0c1118" />
        <rect x="21" y="10" width="2" height="2" fill={accentFill} className={isWorking ? 'aw-anim-blink' : undefined} />
        <rect x="22" y="14" width="3" height="5" fill="#18222e" />
        <rect x="45" y="11" width="3" height="4" fill="#0c1118" />
        <rect x="45" y="10" width="2" height="2" fill={accentFill} className={isWorking ? 'aw-anim-blink' : undefined} />
        <rect x="43" y="14" width="3" height="5" fill="#18222e" />
        {/* Low stealth crest ridge */}
        <rect x="29" y="15" width="10" height="2" fill="#233140" />
        <rect x="31" y="16" width="6" height="1" fill={accentFill} />
        {/* Obsidian armored helmet */}
        <rect x="22" y="17" width="24" height="17" fill="#0a0f15" />
        <rect x="24" y="18" width="20" height="15" fill="#141d27" />
        <rect x="24" y="18" width="20" height="2" fill="#2a3a4c" />
        {/* Cheek armor neon vents */}
        <rect x="22" y="25" width="2" height="5" fill={dimAccentFill} />
        <rect x="22" y="26" width="1" height="2" fill={accentFill} />
        <rect x="44" y="25" width="2" height="5" fill={dimAccentFill} />
        <rect x="45" y="26" width="1" height="2" fill={accentFill} />
        {/* Wraparound recessed cyber visor */}
        <rect x="24" y="21" width="20" height="9" fill="#05080d" />
        <rect x="24" y="21" width="20" height="1" fill="#233242" />
        {isSleeping ? (
          <>
            <rect x="27" y="26" width="5" height="2" fill="#9a82e8" />
            <rect x="36" y="26" width="5" height="2" fill="#9a82e8" />
          </>
        ) : (
          <>
            {/* Sharp slanted rogue optics + bridge scanline */}
            <rect x="26" y="23" width="3" height="2" fill={eyeFill} />
            <rect x="28" y="25" width="4" height="2" fill={eyeFill} />
            <rect x="39" y="23" width="3" height="2" fill={eyeFill} />
            <rect x="36" y="25" width="4" height="2" fill={eyeFill} />
            <rect x="32" y="25" width="4" height="1" fill={dimAccentFill} />
            {!isOffline && !isError && (
              <>
                <rect x="27" y="24" width="1" height="1" fill={glintFill} />
                <rect x="40" y="24" width="1" height="1" fill={glintFill} />
              </>
            )}
          </>
        )}
        {/* Cyber jaw LED grille */}
        <rect x="29" y="31" width="2" height="1" fill={dimAccentFill} />
        <rect x="33" y="31" width="2" height="1" fill={accentFill} />
        <rect x="37" y="31" width="2" height="1" fill={dimAccentFill} />
        {/* Neck & power conduit */}
        <rect x="30" y="34" width="8" height="2" fill="#1c2735" />
        <rect x="33" y="34" width="2" height="2" fill={accentFill} />
        {/* Matte-black armored rogue torso & pauldrons */}
        <rect x="20" y="36" width="28" height="12" fill="#0a0f15" />
        <rect x="22" y="36" width="24" height="11" fill="#151f2b" />
        <rect x="22" y="36" width="24" height="2" fill="#273647" />
        {/* Neon pauldron trims */}
        <rect x="21" y="37" width="3" height="2" fill={accentFill} />
        <rect x="44" y="37" width="3" height="2" fill={accentFill} />
        {/* Chest reactor core & circuit traces */}
        <rect x="30" y="39" width="8" height="6" fill="#070b10" />
        <rect x="32" y="40" width="4" height="4" fill={eyeFill} />
        {!isOffline && !isError && !isSleeping && (
          <rect x="33" y="41" width="2" height="2" fill={glintFill} />
        )}
        <rect x="25" y="40" width="2" height="2" fill={dimAccentFill} />
        <rect x="27" y="42" width="2" height="2" fill={dimAccentFill} />
        <rect x="41" y="40" width="2" height="2" fill={dimAccentFill} />
        <rect x="39" y="42" width="2" height="2" fill={dimAccentFill} />
        {/* Arms */}
        {isWaiting ? (
          <>
            <rect x="17" y="21" width="4" height="15" fill="#151f2b" />
            <rect x="17" y="18" width="5" height="4" fill={eyeFill} />
            <rect x="46" y="39" width="4" height="8" fill="#151f2b" />
          </>
        ) : (
          <>
            <rect x="18" y="39" width="4" height="8" fill="#182433" />
            <rect x="18" y="44" width="4" height="2" fill={dimAccentFill} />
            <g className={isWorking ? 'aw-anim-hand' : undefined}>
              <rect x="44" y="39" width="6" height="6" fill="#1c2a3a" />
              <rect x="46" y="41" width="3" height="2" fill={accentFill} />
            </g>
          </>
        )}
      </g>
    );
  }

  // Hermes (Winged Messenger)
  const eyeFill = isError ? '#ff5c72' : isOffline ? '#4a5366' : '#18243d';
  return (
    <g className={bodyClass}>
      {/* Left and right feathered wings on helmet */}
      <rect x="15" y="13" width="6" height="3" fill="#f8fbff" />
      <rect x="17" y="16" width="6" height="3" fill="#e6eefc" />
      <rect x="19" y="19" width="5" height="3" fill="#ffd66b" />
      <rect x="47" y="13" width="6" height="3" fill="#f8fbff" />
      <rect x="45" y="16" width="6" height="3" fill="#e6eefc" />
      <rect x="44" y="19" width="5" height="3" fill="#ffd66b" />
      {/* Messenger helmet */}
      <rect x="24" y="15" width="20" height="8" fill="#264b78" />
      <rect x="26" y="16" width="16" height="4" fill="#3a6ba3" />
      <rect x="24" y="21" width="20" height="2" fill="#f5c156" />
      {/* Face */}
      <rect x="25" y="23" width="18" height="12" fill="#d9a57e" />
      <rect x="26" y="23" width="16" height="11" fill="#f2c6a0" />
      {isSleeping ? (
        <>
          <rect x="28" y="27" width="4" height="2" fill="#5b496b" />
          <rect x="36" y="27" width="4" height="2" fill="#5b496b" />
        </>
      ) : (
        <>
          <rect x="28" y="26" width="3" height="3" fill={eyeFill} />
          <rect x="37" y="26" width="3" height="3" fill={eyeFill} />
        </>
      )}
      <rect x="32" y="31" width="4" height="1" fill="#b57a5b" />
      {/* Gold courier scarf & swift teal tunic */}
      <rect x="24" y="34" width="20" height="4" fill="#f5c156" />
      <rect x="20" y="36" width="5" height="5" fill="#e3a63b" />
      <rect x="23" y="38" width="22" height="10" fill="#1d6f82" />
      <rect x="25" y="38" width="18" height="9" fill="#2992a8" />
      <rect x="32" y="38" width="4" height="9" fill="#f5c156" />
      {/* Arms */}
      {isWaiting ? (
        <>
          <rect x="16" y="22" width="4" height="15" fill="#2992a8" />
          <rect x="16" y="19" width="4" height="4" fill="#f2c6a0" />
        </>
      ) : (
        <rect
          x="43"
          y="39"
          width="6"
          height="6"
          fill="#f2c6a0"
          className={isWorking ? 'aw-anim-hand' : undefined}
        />
      )}
    </g>
  );
}

function DeskAndMonitor({ kind, state }: { kind: AgentKind; state: AgentState }) {
  const isWorking = state === 'working';
  const isWaiting = state === 'waiting';
  const isSleeping = state === 'sleeping';
  const isError = state === 'error';
  const isOffline = state === 'offline';

  const deskTop =
    kind === 'grokbot' ? '#243140' : kind === 'codex' || kind === 'agy' ? '#42557d' : '#7a523c';
  const deskFront =
    kind === 'grokbot' ? '#131b26' : kind === 'codex' || kind === 'agy' ? '#2c3b5c' : '#57392a';
  const deskLeg =
    kind === 'grokbot' ? '#0b1018' : kind === 'codex' || kind === 'agy' ? '#1e2942' : '#3d261b';

  const screenBg = isOffline
    ? '#0a0f1a'
    : isError
      ? '#3a0e1a'
      : isSleeping
        ? '#141530'
        : kind === 'grokbot'
          ? '#071c12'
          : '#0c1f33';

  return (
    <g>
      {/* Monitor body on right side of desk */}
      <rect x="57" y="25" width="24" height="18" fill="#1b2640" />
      <rect x="58" y="26" width="22" height="16" fill="#32446b" />
      <rect x="60" y="28" width="18" height="12" fill={screenBg} />
      {/* Monitor stand */}
      <rect x="67" y="43" width="4" height="4" fill="#2a3959" />
      <rect x="63" y="46" width="12" height="2" fill="#445985" />

      {/* Monitor screen content by state */}
      {isWorking && (
        <g className="aw-anim-screen">
          <rect x="62" y="30" width="10" height="2" fill={kind === 'grokbot' ? '#39ff14' : '#44f2c3'} />
          <rect x="62" y="33" width="14" height="2" fill={kind === 'grokbot' ? '#7dff6b' : '#7cc6ff'} />
          <rect x="62" y="36" width="8" height="2" fill={kind === 'grokbot' ? '#22c55e' : '#ffd66b'} />
          <rect
            x="72"
            y="36"
            width="2"
            height="2"
            fill={kind === 'grokbot' ? '#39ff14' : '#44f2c3'}
            className="aw-anim-blink"
          />
        </g>
      )}
      {isWaiting && (
        <g>
          <rect x="62" y="30" width="14" height="2" fill="#ffb84d" />
          <rect x="62" y="34" width="9" height="2" fill="#ffe2a3" />
          <rect x="73" y="34" width="3" height="3" fill="#ffb84d" className="aw-anim-blink" />
        </g>
      )}
      {state === 'idle' && (
        <g>
          <rect x="64" y="33" width="4" height="2" fill="#63b3ed" />
          <rect x="70" y="33" width="4" height="2" fill="#3ef0be" opacity="0.7" />
        </g>
      )}
      {isSleeping && (
        <g>
          <rect x="67" y="33" width="4" height="2" fill="#8b74d6" />
          <rect x="69" y="31" width="2" height="2" fill="#8b74d6" />
        </g>
      )}
      {isError && (
        <g className="aw-anim-blink">
          <rect x="64" y="30" width="2" height="2" fill="#ff5c72" />
          <rect x="72" y="30" width="2" height="2" fill="#ff5c72" />
          <rect x="66" y="32" width="6" height="4" fill="#ff5c72" />
          <rect x="64" y="36" width="2" height="2" fill="#ff5c72" />
          <rect x="72" y="36" width="2" height="2" fill="#ff5c72" />
        </g>
      )}
      {isOffline && (
        <g>
          <rect x="62" y="30" width="4" height="1" fill="#232c40" />
          <rect x="64" y="32" width="3" height="1" fill="#1c2436" />
        </g>
      )}

      {/* Power LED */}
      <rect
        x="77"
        y="40"
        width="2"
        height="1"
        fill={isOffline ? '#394257' : isError ? '#ff5c72' : isSleeping ? '#9f7aea' : '#44f2c3'}
      />

      {/* Agent-specific desk prop */}
      {kind === 'codex' && (
        /* Tiny wrench on desk */
        <g>
          <rect x="49" y="45" width="7" height="2" fill="#9fb6d8" />
          <rect x="48" y="44" width="2" height="4" fill="#c7d8f0" />
        </g>
      )}
      {kind === 'agy' && !isOffline && (
        /* Mini floating planet/orb above console */
        <g className={isWorking ? 'aw-anim-float' : undefined}>
          <rect x="50" y="36" width="4" height="4" fill="#b388ff" />
          <rect x="48" y="38" width="8" height="1" fill="#6ee7ff" />
        </g>
      )}
      {kind === 'kimi' && (
        /* Glowing crescent moon desk lamp */
        <g>
          <rect x="82" y="44" width="4" height="4" fill="#3a3359" />
          <rect x="83" y="39" width="2" height="5" fill="#6d629c" />
          <rect x="81" y="35" width="5" height="5" fill={isOffline ? '#4b5569' : '#ffe27a'} />
          <rect x="83" y="36" width="3" height="3" fill="#141e38" />
        </g>
      )}
      {kind === 'hermes' && (
        /* Pixel mail/dispatch stack */
        <g>
          <rect x="81" y="43" width="7" height="5" fill="#f3f6ff" />
          <rect x="82" y="44" width="5" height="1" fill="#f5c156" />
          <rect x="83" y="45" width="3" height="1" fill="#2992a8" />
        </g>
      )}
      {kind === 'grokbot' && (
        /* Neon-green cyber MCP relay beacon */
        <g>
          <rect x="81" y="44" width="7" height="4" fill="#0d131c" />
          <rect x="82" y="44" width="5" height="1" fill="#263647" />
          <g className={isWorking ? 'aw-anim-float' : undefined}>
            <rect x="82" y="38" width="5" height="5" fill={isOffline ? '#2c3747' : '#148735'} />
            <rect x="83" y="39" width="3" height="3" fill={isOffline ? '#3f4c5e' : '#39ff14'} />
            {!isOffline && <rect x="83" y="39" width="1" height="1" fill="#d8ffc7" />}
          </g>
        </g>
      )}

      {/* Main workstation desk surface */}
      <rect x="10" y="48" width="78" height="4" fill={deskTop} />
      <rect
        x="10"
        y="48"
        width="78"
        height="1"
        fill={kind === 'grokbot' && !isOffline ? 'rgba(57,255,20,0.45)' : 'rgba(255,255,255,0.16)'}
      />
      <rect x="12" y="52" width="74" height="4" fill={deskFront} />
      {/* Desk legs */}
      <rect x="14" y="56" width="5" height="11" fill={deskLeg} />
      <rect x="79" y="56" width="5" height="11" fill={deskLeg} />
      {/* Front keyboard */}
      <rect x="33" y="46" width="18" height="2" fill="#1c2740" />
      <rect x="34" y="46" width="16" height="1" fill="#5e76a6" />
    </g>
  );
}

function StateEffects({ state }: { state: AgentState }) {
  if (state === 'working') {
    return (
      <g className="aw-anim-sparks">
        {/* Crisp mint/gold tool sparks near keyboard & console */}
        <rect x="50" y="32" width="2" height="2" fill="#44f2c3" />
        <rect x="49" y="33" width="4" height="1" fill="#a8ffe8" />
        <rect x="54" y="27" width="2" height="2" fill="#ffe07d" />
        <rect x="47" y="25" width="2" height="2" fill="#6ee7ff" />
        <rect x="53" y="38" width="2" height="2" fill="#44f2c3" />
      </g>
    );
  }

  if (state === 'waiting') {
    return (
      <g className="aw-anim-float">
        {/* Stepped amber question bubble */}
        <rect x="6" y="6" width="15" height="13" fill="#ffb84d" />
        <rect x="8" y="8" width="11" height="9" fill="#211608" />
        <rect x="11" y="19" width="3" height="2" fill="#ffb84d" />
        {/* Pixel '?' glyph */}
        <rect x="11" y="9" width="5" height="2" fill="#ffd87a" />
        <rect x="14" y="11" width="2" height="2" fill="#ffd87a" />
        <rect x="12" y="12" width="2" height="2" fill="#ffd87a" />
        <rect x="12" y="15" width="2" height="2" fill="#ffd87a" />
      </g>
    );
  }

  if (state === 'idle') {
    return (
      <g>
        {/* Warm ceramic coffee mug on desk */}
        <rect x="14" y="41" width="8" height="7" fill="#f3ebd8" />
        <rect x="15" y="42" width="6" height="2" fill="#6e4128" />
        <rect x="22" y="42" width="2" height="4" fill="#d9ccb2" />
        <rect x="14" y="45" width="8" height="2" fill="#e59f4c" />
        {/* Rising pixel coffee steam */}
        <g className="aw-anim-steam">
          <rect x="16" y="36" width="2" height="3" fill="#f5e6cc" opacity="0.85" />
          <rect x="18" y="32" width="2" height="3" fill="#f5e6cc" opacity="0.65" />
          <rect x="16" y="28" width="2" height="2" fill="#f5e6cc" opacity="0.45" />
          <rect x="20" y="35" width="2" height="3" fill="#f5e6cc" opacity="0.7" />
          <rect x="21" y="30" width="2" height="2" fill="#f5e6cc" opacity="0.4" />
        </g>
      </g>
    );
  }

  if (state === 'sleeping') {
    return (
      <g className="aw-anim-zzz">
        {/* Three floating violet Zzz glyphs drifting clear of character */}
        {/* Large Z */}
        <rect x="52" y="7" width="7" height="2" fill="#c9b0ff" />
        <rect x="56" y="9" width="2" height="2" fill="#c9b0ff" />
        <rect x="54" y="11" width="2" height="2" fill="#c9b0ff" />
        <rect x="52" y="13" width="7" height="2" fill="#c9b0ff" />
        {/* Medium z */}
        <rect x="48" y="16" width="5" height="2" fill="#a985ff" />
        <rect x="50" y="18" width="2" height="2" fill="#a985ff" />
        <rect x="48" y="20" width="5" height="2" fill="#a985ff" />
        {/* Small z */}
        <rect x="45" y="23" width="3" height="1" fill="#8b66e8" />
        <rect x="46" y="24" width="1" height="1" fill="#8b66e8" />
        <rect x="45" y="25" width="3" height="1" fill="#8b66e8" />
      </g>
    );
  }

  if (state === 'error') {
    return (
      <g className="aw-anim-blink">
        {/* Crimson pixel alert badge with ! */}
        <rect x="6" y="5" width="15" height="14" fill="#ff4d67" />
        <rect x="8" y="7" width="11" height="10" fill="#2e0912" />
        <rect x="12" y="8" width="3" height="5" fill="#ff7a8c" />
        <rect x="12" y="14" width="3" height="2" fill="#ff7a8c" />
      </g>
    );
  }

  // offline: tiny unplugged power cue
  return (
    <g>
      <rect x="13" y="44" width="5" height="4" fill="#59647a" />
      <rect x="14" y="42" width="1" height="2" fill="#8a96ad" />
      <rect x="16" y="42" width="1" height="2" fill="#8a96ad" />
      <rect x="8" y="46" width="5" height="2" fill="#3a4357" />
    </g>
  );
}

export const PixelWorkstationScene = React.memo(function PixelWorkstationScene({
  kind,
  state,
  compact = false,
}: WorkstationSceneProps) {
  const isOffline = state === 'offline';
  const isSleeping = state === 'sleeping';
  const isError = state === 'error';

  const lampConeFill = isOffline
    ? 'none'
    : isError
      ? 'rgba(255, 84, 112, 0.12)'
      : isSleeping
        ? 'rgba(155, 116, 255, 0.08)'
        : 'rgba(255, 214, 128, 0.11)';

  const lampBulbFill = isOffline
    ? '#3a4459'
    : isError
      ? '#ff5c72'
      : isSleeping
        ? '#9d7ef0'
        : '#ffd875';

  return (
    <svg
      className={`aw-scene-svg${isOffline ? ' aw-scene-offline' : ''}${compact ? ' aw-scene-compact' : ''}`}
      viewBox="0 0 132 62"
      shapeRendering="crispEdges"
      role="img"
      aria-label={`${AGENT_DISPLAY_NAMES[kind]} workstation (${state})`}
    >
      {/* Back wall & floor plinth (wide 132x62 pixel workshop bay) */}
      <rect x="0" y="0" width="132" height="46" fill="#131c35" />
      <rect x="0" y="46" width="132" height="16" fill="#182342" />
      <rect x="0" y="46" width="132" height="2" fill="#25355e" />
      {/* Subtle floor tile seams */}
      <rect x="22" y="48" width="1" height="14" fill="#1f2d52" />
      <rect x="44" y="48" width="1" height="14" fill="#1f2d52" />
      <rect x="66" y="48" width="1" height="14" fill="#1f2d52" />
      <rect x="88" y="48" width="1" height="14" fill="#1f2d52" />
      <rect x="110" y="48" width="1" height="14" fill="#1f2d52" />
      <rect x="0" y="55" width="132" height="1" fill="#1f2d52" />

      {/* Subtle room wall shelf on far right for cozy workshop depth */}
      <rect x="110" y="16" width="16" height="2" fill="#2b3d6b" />
      <rect x="112" y="10" width="3" height="6" fill="#3a528a" />
      <rect x="116" y="12" width="3" height="4" fill="#5e4b96" />
      <rect x="120" y="11" width="3" height="5" fill="#2d7a78" />
      {/* Tiny pixel potted plant on far left floor */}
      <rect x="6" y="44" width="7" height="5" fill="#8f4e38" />
      <rect x="5" y="43" width="9" height="2" fill="#b36549" />
      <rect x="7" y="38" width="2" height="5" fill="#2fb380" />
      <rect x="9" y="36" width="2" height="7" fill="#3ef0be" />
      <rect x="11" y="39" width="2" height="4" fill="#268f68" />

      {/* Centered workstation bay shifted +18px horizontally, -4px vertically */}
      <g transform="translate(18, -4)">
        {/* Hanging warm workshop lamp + pixel light cone */}
        <rect x="47" y="4" width="2" height="3" fill="#2f416e" />
        <rect x="42" y="7" width="12" height="3" fill="#3a4f80" />
        <rect x="45" y="10" width="6" height="2" fill={lampBulbFill} />
        {lampConeFill !== 'none' && (
          <polygon points="43,12 53,12 82,52 14,52" fill={lampConeFill} />
        )}

        {/* Desk floor shadow */}
        <rect x="12" y="61" width="74" height="3" fill="#0d1428" opacity="0.7" />

        {/* Chair back behind character */}
        <rect x="20" y="32" width="28" height="16" fill="#1b2745" />
        <rect x="22" y="34" width="24" height="12" fill="#233359" />

        {/* Pixel character */}
        <CharacterBody kind={kind} state={state} />

        {/* Desk, monitor & props */}
        <DeskAndMonitor kind={kind} state={state} />

        {/* Unmistakable state effect overlay */}
        <StateEffects state={state} />
      </g>
    </svg>
  );
});
