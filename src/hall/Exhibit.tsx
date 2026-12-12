import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard, Edges } from '@react-three/drei'
import * as THREE from 'three'
import { CharacterModel, MODEL_FEET_Y } from '../character/CharacterModel'
import { DEFAULT_CHARACTER_CLASS, DEFAULT_GENDER } from '../character/characterOptions'
import { startedOnCanvas } from '../game/pointerSource'
import { PLINTH_SIZE, type ExhibitSlot } from './hallLayout'
import type { Honoree } from './honorees'

const PLAQUE_WIDTH = 512
const PLAQUE_HEIGHT = 288

const PLINTH_TOP = 0.75
const STATUE_SCALE = 0.62
// CharacterModel วางเท้าไว้ที่ MODEL_FEET_Y (ต่ำกว่าจุดกำเนิด) ยกกลุ่มขึ้นเท่านั้น
// เท้าจึงแตะผิวฐานพอดี ไม่จมลงไปในฐาน
const STATUE_Y = PLINTH_TOP - MODEL_FEET_Y * STATUE_SCALE
const GLASS_SIZE = PLINTH_SIZE - 0.12
const GLASS_HEIGHT = 1.15
// ป้ายลอยขยาย 20% เมื่อเดินเข้ามาใกล้ (ช่องที่ใกล้ที่สุดในระยะกด E)
const NEAR_SCALE = 1.2

// ป้ายวาดลงบน <canvas> แล้วเอาไปแปะเป็นเท็กซ์เจอร์ แทนที่จะใช้ตัวหนังสือ 3 มิติ
// ของ drei — เหตุผลเดียวคือภาษาไทย: <Text> ของ drei ใช้ฟอนต์ที่มันแพ็กมาเอง
// ซึ่งไม่มีสระกับวรรณยุกต์ไทย ชื่อคนในหอจะกลายเป็นกล่องสี่เหลี่ยม ส่วน canvas
// 2d ใช้ฟอนต์ของหน้าเว็บ จึงได้ภาษาไทยที่ถูกต้องฟรี ๆ และยังเป็นวิธีเดียวกับที่
// Ground.tsx สร้างพื้นกับกำแพงอยู่แล้ว
function drawPlaque(ctx: CanvasRenderingContext2D, honoree: Honoree) {
  const W = PLAQUE_WIDTH
  const H = PLAQUE_HEIGHT
  ctx.clearRect(0, 0, W, H)

  // แผ่นทองสัมฤทธิ์
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#3a2f17')
  bg.addColorStop(0.5, '#241c0d')
  bg.addColorStop(1, '#161008')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  ctx.strokeStyle = '#f0c85a'
  ctx.lineWidth = 6
  ctx.strokeRect(10, 10, W - 20, H - 20)
  ctx.strokeStyle = 'rgba(240, 200, 90, 0.35)'
  ctx.lineWidth = 2
  ctx.strokeRect(22, 22, W - 44, H - 44)

  ctx.textAlign = 'center'
  const font = (size: number, weight = '400') =>
    `${weight} ${size}px "Noto Sans Thai", "Segoe UI", sans-serif`

  let y = 74
  if (honoree.title) {
    ctx.fillStyle = '#c9a24a'
    ctx.font = font(24)
    ctx.fillText(honoree.title, W / 2, y)
    y += 48
  }

  // ชื่อ — ตัวใหญ่สุดบนป้าย ย่อขนาดลงถ้าชื่อยาวจนล้นขอบ ดีกว่าปล่อยให้ตัวอักษร
  // วิ่งออกนอกกรอบทอง
  ctx.fillStyle = '#f5e6c8'
  let nameSize = 46
  ctx.font = font(nameSize, '700')
  while (ctx.measureText(honoree.displayName).width > W - 80 && nameSize > 22) {
    nameSize -= 2
    ctx.font = font(nameSize, '700')
  }
  ctx.fillText(honoree.displayName, W / 2, y + nameSize * 0.35)
  y += nameSize + 24

  if (honoree.characterName) {
    ctx.fillStyle = '#b9a87f'
    ctx.font = font(22)
    ctx.fillText(`"${honoree.characterName}"`, W / 2, y)
    y += 34
  }

  const facts: string[] = []
  if (honoree.monstersDefeated != null) facts.push(`กำจัด ${honoree.monstersDefeated} ตัว`)
  if (honoree.completedAt) {
    facts.push(new Date(honoree.completedAt).toLocaleDateString('th-TH', { dateStyle: 'medium' }))
  }
  if (facts.length > 0) {
    ctx.fillStyle = '#8f8266'
    ctx.font = font(20)
    ctx.fillText(facts.join('  ·  '), W / 2, y)
  }
}

function useCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D) => void,
  width: number,
  height: number,
  deps: unknown[],
): THREE.CanvasTexture {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx) draw(ctx)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  // ฟอนต์ไทยเป็นเว็บฟอนต์ ถ้าวาดก่อนมันโหลดเสร็จ canvas จะใช้ฟอนต์สำรองแล้ว
  // ค้างอยู่แบบนั้นตลอดอายุของเท็กซ์เจอร์ — วาดซ้ำอีกรอบเมื่อฟอนต์พร้อม
  useEffect(() => {
    let cancelled = false
    document.fonts?.ready.then(() => {
      if (cancelled) return
      const ctx = (texture.image as HTMLCanvasElement).getContext('2d')
      if (!ctx) return
      draw(ctx)
      texture.needsUpdate = true
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texture, ...deps])

  useEffect(() => () => texture.dispose(), [texture])

  return texture
}

// หนึ่งช่องจัดแสดง: ฐาน + รูปปั้นตัวละครที่คนนั้นเคยใช้เล่น + ป้ายบนผนังด้านหลัง
export function Exhibit({
  honoree,
  slot,
  selected,
  nearRef,
  onSelect,
}: {
  honoree: Honoree
  slot: ExhibitSlot
  selected: boolean
  // id ของช่องที่ผู้เล่นยืนใกล้ที่สุด อ่านจาก ref ทุกเฟรม ไม่ผ่าน React state
  nearRef: React.RefObject<string | null>
  onSelect: () => void
}) {
  const texture = useCanvasTexture(
    (ctx) => drawPlaque(ctx, honoree),
    PLAQUE_WIDTH,
    PLAQUE_HEIGHT,
    [honoree],
  )
  const statue = useRef<THREE.Group>(null)
  const label = useRef<THREE.Mesh>(null)
  const [x, z] = slot.position

  // รูปปั้นหมุนช้า ๆ เหมือนของจัดแสดงในตู้กระจก และหมุนเร็วขึ้นนิดหน่อยตอนถูกเลือก
  useFrame((_, delta) => {
    if (statue.current) statue.current.rotation.y += delta * (selected ? 0.6 : 0.25)
    if (label.current) {
      const goal = nearRef.current === honoree.id ? NEAR_SCALE : 1
      const s = THREE.MathUtils.damp(label.current.scale.x, goal, 8, delta)
      label.current.scale.setScalar(s)
    }
  })

  return (
    <group position={[x, 0, z]} rotation={[0, slot.rotationY, 0]}>
      {/* ฐาน — ขนาดตรงกับ exhibitColliders() ที่กันไม่ให้เดินทะลุ */}
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[PLINTH_SIZE, 0.7, PLINTH_SIZE]} />
        <meshStandardMaterial color={selected ? '#d8c89a' : '#c3b490'} roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.72, 0]}>
        <boxGeometry args={[PLINTH_SIZE + 0.16, 0.06, PLINTH_SIZE + 0.16]} />
        <meshStandardMaterial color="#f0c85a" metalness={0.6} roughness={0.35} />
      </mesh>

      {/* รูปปั้นตัวละคร เล็กกว่าตัวจริงเพื่อให้ยังเห็นป้ายด้านหลัง */}
      <group ref={statue} position={[0, STATUE_Y, 0]} scale={STATUE_SCALE}>
        <CharacterModel
          appearance={{
            characterClass: honoree.characterClass ?? DEFAULT_CHARACTER_CLASS,
            gender: honoree.gender ?? DEFAULT_GENDER,
            skinColor: honoree.skinColor ?? '#e8b98a',
            shirtColor: honoree.shirtColor,
          }}
        />
      </group>

      {/* ตู้กระจกครอบรูปปั้น — โปร่งใส ไม่เขียน depth จะได้ไม่บังรูปปั้นข้างใน */}
      <mesh position={[0, PLINTH_TOP + GLASS_HEIGHT / 2, 0]} renderOrder={1}>
        <boxGeometry args={[GLASS_SIZE, GLASS_HEIGHT, GLASS_SIZE]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.06}
          roughness={0}
          metalness={0}
          clearcoat={1}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
        {/* เส้นขอบบาง ๆ ให้รู้ว่ามีกระจก — กระจกใสล้วนจะมองไม่เห็นเลย */}
        <Edges color="#ffffff" transparent opacity={0.45} />
      </mesh>
      {/* กรอบทองบนฝาตู้ */}
      <mesh position={[0, PLINTH_TOP + GLASS_HEIGHT, 0]}>
        <boxGeometry args={[GLASS_SIZE + 0.06, 0.05, GLASS_SIZE + 0.06]} />
        <meshStandardMaterial color="#f0c85a" metalness={0.6} roughness={0.35} />
      </mesh>

      {/* ป้ายข้อมูลลอยเหนือตู้ — แสดงตลอด ไม่ต้องคลิก
          <Billboard> ทำให้มันหันเข้าหากล้องเสมอ เพราะช่องจัดแสดงหันไปคนละทาง
          ตามผนัง และอยู่นอกกลุ่มที่หมุน (statue) ไม่งั้นป้ายจะหมุนหนีไปด้วย */}
      <Billboard position={[0, PLINTH_TOP + GLASS_HEIGHT + 0.6, 0]}>
        <mesh ref={label} renderOrder={2}>
          <planeGeometry args={[1.6, 0.9]} />
          <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      </Billboard>

      {/* ป้าย ติดผนังด้านหลังฐาน หันออกมาทางเดียวกับที่ฐานหันหน้า
          onClick อยู่ตรงนี้ที่เดียว (ไม่ใช่ที่รูปปั้น) เพราะรูปปั้นหมุนอยู่ตลอด
          การเล็งคลิกของที่หมุนไปมาเป็นเรื่องน่ารำคาญ ส่วนป้ายอยู่นิ่ง */}
      <mesh
        position={[0, 1.95, -1.1]}
        onClick={(e) => {
          // เหตุผลเดียวกับพื้นกับมอนสเตอร์ในดันเจี้ยน: ตัวจับคลิกของ r3f ผูกอยู่
          // กับ "พ่อ" ของ canvas ไม่ใช่ canvas เอง คลิกบน HTML ที่ลอยทับอยู่
          // จึงยิงทะลุเข้าฉากมาด้วย (ดู pointerSource.ts)
          if (!startedOnCanvas(e.nativeEvent.target)) return
          e.stopPropagation()
          onSelect()
        }}
      >
        <planeGeometry args={[2.1, 1.18]} />
        <meshStandardMaterial
          map={texture}
          emissiveMap={texture}
          emissive="#ffffff"
          emissiveIntensity={selected ? 0.55 : 0.28}
          roughness={0.6}
        />
      </mesh>

      {/* ไฟส่องป้าย ทำให้แต่ละช่องอ่านเป็น "ที่จัดแสดง" ไม่ใช่กล่องวางกลางห้อง */}
      <pointLight position={[0, 2.6, 0.6]} color="#ffdf9e" intensity={selected ? 9 : 4} distance={5} decay={2} />
    </group>
  )
}
