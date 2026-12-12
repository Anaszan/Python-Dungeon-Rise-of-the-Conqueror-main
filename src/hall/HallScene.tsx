import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Sparkles, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { Ground } from '../game/Ground'
import { IsoCamera } from '../game/IsoCamera'
import { useWalker } from '../game/useWalker'
import { CharacterModel } from '../character/CharacterModel'
import { DEFAULT_CHARACTER_CLASS } from '../character/characterOptions'
import { useGameStore } from '../game/store'
import { cancelClickMove, clickMoveTarget, setClickMoveTarget } from '../game/clickMove'
import { findPath } from '../game/pathfind'
import { Bookshelf, Brazier, Crystal, FloatingTome, ReadingDesk, RuneCircle, Torch } from '../game/DungeonProps'
import type { PropProps } from '../game/DungeonProps'
import type { DecorationKind } from '../game/levels'
import { Exhibit } from './Exhibit'
import { HALL_THEME } from './hallTheme'
import {
  BACKDROP_COLLIDERS,
  DECORATION_COLLIDERS,
  EXHIBIT_SLOTS,
  HALL_DECORATIONS,
  HALL_REGIONS,
  HALL_SPAWN,
  HALL_WALLS,
  INSPECT_RANGE,
  PLINTH_SIZE,
  exhibitColliders,
  roomAt,
} from './hallLayout'
import type { Honoree } from './honorees'

// ของตกแต่งที่หอใช้ — ยืมจาก DungeonProps ทั้งหมด ตู้หนังสือกับโต๊ะอ่านหนังสือ
// มาจากด่าน 5 ซึ่งเป็นหอสมุดอยู่แล้ว ตารางนี้แคบกว่าของ GameScene เพราะหอ
// ไม่ได้ใช้โลงศพ กรง หรือกับดักหนาม
const HALL_PROPS: Partial<Record<DecorationKind, (props: PropProps) => React.ReactElement>> = {
  bookshelf: Bookshelf,
  desk: ReadingDesk,
  brazier: Brazier,
  crystal: Crystal,
  tome: FloatingTome,
  runeCircle: RuneCircle,
  torch: Torch,
}

// ผนังโค้ง เสา ธง คบเพลิง หน้าต่างกระจกสี — สร้างจาก blender/build_hall_backdrop.py
// วางที่ศูนย์กลางได้เลยเพราะสคริปต์สร้างไว้ในพิกัดเกมแล้ว
const BACKDROP_URL = '/models/hall/HallBackdrop.glb'

function HallBackdrop() {
  const { scene } = useGLTF(BACKDROP_URL)
  return <primitive object={scene} />
}

// ผู้เข้าชม — ตัวละครของผู้เล่นเอง เดินด้วยกลไกเดียวกับในดันเจี้ยน (useWalker)
// ต่างกันแค่ไม่มีตะเกียง เพราะห้องสว่างอยู่แล้ว และไม่มีท่าร่ายคาถา
function Visitor({
  positionRef,
  walls,
  frozen,
}: {
  positionRef: React.RefObject<THREE.Vector3>
  walls: typeof HALL_WALLS
  frozen: boolean
}) {
  const root = useRef<THREE.Group>(null)
  const characterClass = useGameStore((s) => s.characterClass) ?? DEFAULT_CHARACTER_CLASS
  const gender = useGameStore((s) => s.gender)
  const skinColor = useGameStore((s) => s.skinColor)
  const shirtColor = useGameStore((s) => s.shirtColor)
  const frozenRef = useRef(frozen)
  frozenRef.current = frozen

  const walking = useWalker({
    rootRef: root,
    positionRef,
    regions: HALL_REGIONS,
    walls,
    isActive: () => !frozenRef.current,
  })

  return (
    <group ref={root} position={HALL_SPAWN}>
      <CharacterModel
        appearance={{ characterClass, gender, skinColor, shirtColor }}
        moving={walking}
      />
    </group>
  )
}

// วงแหวนบนพื้นตรงที่คลิกไว้ เหมือนในดันเจี้ยน (GameScene) อ่านจาก module state
// ตรง ๆ ทุกเฟรมแทนที่จะผ่าน React เพราะปลายทางเปลี่ยนทุกคลิกและล้างตัวเองกลางทาง
function ClickMoveMarker() {
  const ring = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    const mesh = ring.current
    if (!mesh) return
    mesh.visible = clickMoveTarget.active
    if (!mesh.visible) return
    mesh.position.set(clickMoveTarget.x, 0.03, clickMoveTarget.z)
    mesh.rotation.z += delta * 1.6
  })
  return (
    <mesh ref={ring} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.22, 0.32, 24, 1, 0, Math.PI * 1.5]} />
      <meshBasicMaterial color="#f0c85a" transparent opacity={0.85} depthWrite={false} />
    </mesh>
  )
}

export function HallScene({
  honorees,
  selectedId,
  onSelect,
  onRoomChange,
  onNearChange,
  frozen,
}: {
  honorees: Honoree[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  // ชื่อห้องที่กำลังยืนอยู่ ส่งออกไปให้ป้ายบอกห้องข้างนอก canvas
  onRoomChange: (roomId: string | null) => void
  // คนที่ยืนอยู่ใกล้พอจะกด E ดูได้ ส่งออกไปให้พรอมต์ข้างนอก canvas
  onNearChange: (id: string | null) => void
  frozen: boolean
}) {
  // ตำแหน่งของผู้เข้าชม เป็นของหอเอง ไม่ใช่ playerPosition ของดันเจี้ยน —
  // การเดินดูหอต้องไม่ย้ายตัวละครในด่านที่ค้างไว้
  const position = useRef(new THREE.Vector3(...HALL_SPAWN))
  const lastRoom = useRef<string | null>(null)
  const lastNear = useRef<string | null>(null)

  // ฐานทุกช่อง ไม่ใช่เฉพาะช่องที่มีคน — ช่องว่างตั้งฐานเปล่าไว้แล้ว (ดูข้างล่าง)
  // และฐานที่เดินทะลุได้ก็คือฐานที่ไม่ได้เป็นฐาน
  //
  // ผลพลอยได้: ทางเดินในหอไม่เปลี่ยนตามจำนวนคนบนหออีกต่อไป คงที่ตลอด ซึ่งตรง
  // กับที่ hallLayout.test.ts ทดสอบอยู่แล้ว (มันใช้กรณีแย่ที่สุด = ฐานครบทุกช่อง)
  const colliders = useMemo(
    () => [
      ...HALL_WALLS,
      ...exhibitColliders(EXHIBIT_SLOTS.length),
      ...DECORATION_COLLIDERS,
      ...BACKDROP_COLLIDERS,
    ],
    [],
  )

  // เข้ามาใหม่ทุกครั้งเริ่มที่ประตู ไม่ใช่ที่ที่ยืนค้างไว้รอบที่แล้ว
  useEffect(() => {
    position.current.set(...HALL_SPAWN)
    cancelClickMove()
    return () => cancelClickMove()
  }, [])

  useFrame(() => {
    const { x, z } = position.current
    const room = roomAt(x, z)
    const id = room?.id ?? null
    if (id !== lastRoom.current) {
      lastRoom.current = id
      onRoomChange(id)
    }

    // ของจัดแสดงที่ใกล้ที่สุดในระยะกด E — เทียบระยะกำลังสองไว้ก่อน ไม่ต้องถอด
    // รากทุกเฟรมสำหรับของที่มีไม่กี่สิบชิ้น
    let nearest: string | null = null
    let best = INSPECT_RANGE * INSPECT_RANGE
    for (let i = 0; i < honorees.length && i < EXHIBIT_SLOTS.length; i++) {
      const [sx, sz] = EXHIBIT_SLOTS[i].position
      const d = (x - sx) ** 2 + (z - sz) ** 2
      if (d < best) {
        best = d
        nearest = honorees[i].id
      }
    }
    if (nearest !== lastNear.current) {
      lastNear.current = nearest
      onNearChange(nearest)
    }
  })

  return (
    <>
      <IsoCamera target={position} />
      <color attach="background" args={[HALL_THEME.fog.color]} />
      <fog attach="fog" args={[HALL_THEME.fog.color, HALL_THEME.fog.near, HALL_THEME.fog.far]} />
      {/* ต่างจากดันเจี้ยนตรงนี้ที่สุด: ห้องนี้มีไฟส่องทั้งห้องจริง ๆ ไม่ใช่มีแค่
          ตะเกียงที่ติดตัวผู้เล่น ป้ายที่ต้องเดินเอาไฟไปส่องทีละอันคือป้ายที่
          ไม่มีใครอ่านจนครบ */}
      <ambientLight intensity={HALL_THEME.ambient.intensity} color={HALL_THEME.ambient.color} />
      <directionalLight position={[12, 20, 8]} intensity={0.55} color="#fff0d0" />
      <directionalLight position={[-14, 16, -10]} intensity={0.3} color="#cfd8ff" />
      <Sparkles
        count={HALL_THEME.motes.count}
        scale={HALL_THEME.motes.scale}
        size={HALL_THEME.motes.size}
        speed={HALL_THEME.motes.speed}
        opacity={HALL_THEME.motes.opacity}
        color={HALL_THEME.motes.color}
      />

      <Ground
        regions={HALL_REGIONS}
        walls={HALL_WALLS}
        theme={HALL_THEME}
        onFloorClick={(x, z) => {
          if (frozen) return
          // อ้อมฐานรูปปั้นด้วย ไม่ใช่แค่กำแพง — เดินตรงเข้าหาป้ายที่มีฐานขวางอยู่
          // คือการเดินไปชนฐานแล้วค้าง
          const route = findPath(position.current.x, position.current.z, x, z, HALL_REGIONS, colliders)
          if (!route) return
          setClickMoveTarget(x, z, route)
          // คลิกพื้นคือการเลิกสนใจป้ายที่เปิดค้างอยู่
          onSelect(null)
        }}
      />
      {/* fallback ว่าง: ห้องเดินได้ตั้งแต่ก่อนฉากหลังโหลดเสร็จ */}
      <Suspense fallback={null}>
        <HallBackdrop />
      </Suspense>

      {/* พรมแดงกลางห้อง ยกพื้นขึ้นมานิดเดียวให้ไม่ z-fight กับพื้นไม้ ไม่ใช่
          สิ่งกีดขวาง เดินทับได้ตามปกติ */}
      <mesh position={[0, 0.02, 1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5, 17]} />
        <meshStandardMaterial color="#8c2a28" roughness={0.9} />
      </mesh>

      <ClickMoveMarker />
      <Visitor positionRef={position} walls={colliders} frozen={frozen} />

      {/* สิ่งที่ทำให้สองห้องนี้เป็นหอสมุด ไม่ใช่ห้องเปล่าที่มีป้ายติดผนัง —
          ตู้หนังสือเป็นเกาะกลางห้อง โต๊ะอ่านหนังสือ เชิงเทียน และวงรูนกลาง
          ห้องในสุด ตำแหน่งทั้งหมดอยู่ใน hallLayout ที่เดียวกับช่องจัดแสดง
          เทสจึงยืนยันได้ว่าไม่มีชิ้นไหนไปทับป้ายหรือขวางประตู */}
      {HALL_DECORATIONS.map((deco, i) => {
        const Prop = HALL_PROPS[deco.kind]
        if (!Prop) return null
        return <Prop key={i} position={deco.position} rotationY={deco.rotationY} color={deco.color} />
      })}

      {/* ช่องที่ยังไม่มีคน — ฐานเปล่า ไม่มีรูปปั้น ไม่มีป้าย
          ก่อนหน้านี้ช่องว่างคือพื้นเปล่า ทำให้หอที่มีคนสี่คนดูเหมือนหอที่ออกแบบ
          มาสำหรับสี่คนพอดี ฐานเปล่าบอกว่ายังมีที่ว่างรออยู่ ซึ่งเป็นเรื่องของ
          หอเกียรติยศโดยตรง แต่ละอันเตี้ยกว่าฐานจริงเล็กน้อยและไม่มีขอบทอง
          เพื่อไม่ให้แย่งสายตาไปจากคนที่อยู่บนหอจริง ๆ */}
      {EXHIBIT_SLOTS.slice(honorees.length).map((slot, i) => (
        <mesh key={`empty-${i}`} position={[slot.position[0], 0.3, slot.position[1]]} receiveShadow>
          <boxGeometry args={[PLINTH_SIZE, 0.6, PLINTH_SIZE]} />
          <meshStandardMaterial color="#6d5f45" roughness={0.9} />
        </mesh>
      ))}

      {/* คนล้นช่อง (หอโตเกินผังที่มี) จะถูกตัดออกตรงนี้ — ดีกว่าเอาไปซ้อนกัน
          อยู่ที่ช่องสุดท้ายจนอ่านไม่ออกว่าใครเป็นใคร ตัวนับข้างนอก canvas
          บอกจำนวนที่ยังไม่ได้แสดงไว้ให้ */}
      {honorees.slice(0, EXHIBIT_SLOTS.length).map((honoree, i) => (
        <Exhibit
          key={honoree.id}
          honoree={honoree}
          slot={EXHIBIT_SLOTS[i]}
          selected={selectedId === honoree.id}
          nearRef={lastNear}
          onSelect={() => onSelect(honoree.id)}
        />
      ))}
    </>
  )
}
