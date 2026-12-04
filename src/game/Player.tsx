import { useRef, type RefObject } from 'react'
import * as THREE from 'three'
import {
  LANTERN_HEIGHT,
  LANTERN_INTENSITY,
  LANTERN_RADIUS,
  LIGHT_DECAY,
} from './constants'
import type { Region, Wall } from './dungeon'
import { useWalker } from './useWalker'
import { useGameStore } from './store'
import { DEFAULT_CHARACTER_CLASS } from '../character/characterOptions'
import { CharacterModel } from '../character/CharacterModel'
import { CastAura } from '../character/CastAura'
import { useCastSignal } from '../character/cast'

export function Player({
  positionRef,
  regions,
  walls,
}: {
  positionRef: RefObject<THREE.Vector3>
  regions: Region[]
  walls: Wall[]
}) {
  const root = useRef<THREE.Group>(null)
  const characterClass = useGameStore((s) => s.characterClass) ?? DEFAULT_CHARACTER_CLASS
  const gender = useGameStore((s) => s.gender)
  const skinColor = useGameStore((s) => s.skinColor)
  const shirtColor = useGameStore((s) => s.shirtColor)
  // The last spell that actually went off (TargetPanel fires it). This is the
  // only player-side copy of the character that casts — the profile portrait
  // passes nothing and just stands there.
  const cast = useCastSignal()

  // The walk itself is shared with the hall of fame's visitor (useWalker).
  // What stays here is what makes this body the *dungeon's* player: the
  // lantern, the casting pose, and when it is allowed to move at all.
  const walking = useWalker({
    rootRef: root,
    positionRef,
    regions,
    walls,
    isActive: () => {
      const state = useGameStore.getState()
      // A boss entrance freezes the player the same way a pause does: the
      // cutscene is something to watch, not to walk out of. The hall of fame
      // freezes them for a more mechanical reason — it has a walkable floor
      // of its own and shares this keyboard and this clickMove state, so a
      // stroll around the hall would otherwise walk this body too, blind,
      // behind the overlay (see store.hallOpen).
      return state.phase === 'exploring' && !state.paused && !state.bossReveal && !state.hallOpen
    },
  })

  return (
    <group ref={root} position={[0, 0.6, 0]}>
      {/* The lantern the player carries through the dark. It hangs off the
          root rather than the model, so the pool of light stays put while the
          walk cycle bobs the character inside it. This is the only light that
          follows the player, so how far they can see is exactly
          LANTERN_RADIUS in every direction until they reach a torch. */}
      <pointLight
        position={[0, LANTERN_HEIGHT, 0]}
        color="#ffc978"
        intensity={LANTERN_INTENSITY}
        distance={LANTERN_RADIUS}
        decay={LIGHT_DECAY}
      />
      <CharacterModel appearance={{ characterClass, gender, skinColor, shirtColor }} moving={walking} cast={cast} />
      {/* The glow and the rune ring that go with the pose. Inside the same
          group, so a cast that carries on while the player walks travels with
          them instead of being left behind on the floor. */}
      <CastAura characterClass={characterClass} cast={cast} />
    </group>
  )
}
