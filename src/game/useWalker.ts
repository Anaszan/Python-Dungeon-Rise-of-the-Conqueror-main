import { useRef, useState, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useKeyboardMap } from './useKeyboardMap'
import { touchMoveState } from './TouchJoystick'
import { PLAYER_SPEED } from './constants'
import { canStandAt, hitsWall, isWalkable, type Region, type Wall } from './dungeon'
import { cancelClickMove, clickMoveDirection } from './clickMove'

// การเดินของร่างหนึ่งร่างบนผัง — คีย์บอร์ด จอยสติ๊ก และการคลิกเดิน รวมถึงการ
// ชนกำแพงและการไถลไปตามผนัง
//
// แยกออกมาจาก Player.tsx ตอนทำหอเชิดชูเกียรติ ซึ่งเป็นฉากเดินได้ฉากที่สองของเกม
// ที่ใช้ Region/Wall ชุดเดียวกันแต่ไม่มีมอนสเตอร์ ตะเกียง หรือท่าร่ายคาถาเลย
// การก๊อบปี้ลูปเดินไปไว้อีกที่แปลว่าวันที่แก้บั๊กการเดิน จะมีอยู่ที่หนึ่งที่ถูกลืม
//
// สิ่งที่ยังอยู่ฝั่งผู้เรียก: ร่างหน้าตาเป็นอย่างไร มีไฟติดตัวไหม และ "ตอนนี้ขยับได้
// หรือเปล่า" (isActive) ซึ่งในดันเจี้ยนคือเรื่องของเฟสเกมกับคัตซีนบอส ส่วนในหอ
// เป็นแค่เรื่องว่าแผงข้อมูลเปิดค้างอยู่หรือไม่
export function useWalker({
  rootRef,
  positionRef,
  regions,
  walls,
  isActive,
}: {
  rootRef: RefObject<THREE.Group | null>
  positionRef: RefObject<THREE.Vector3>
  regions: Region[]
  walls: Wall[]
  // ถามทุกเฟรม ไม่ใช่ค่าคงที่: เฟสเกมเปลี่ยนระหว่างเฟรมได้
  isActive: () => boolean
}): boolean {
  const move = useKeyboardMap()
  const facing = useRef(0)
  const dir = useRef(new THREE.Vector3())
  // ค่าเดียวต่อเฟรมที่โมเดลต้องรู้: กำลังเดินอยู่หรือเปล่า เป็น state ไม่ใช่ ref
  // เพราะวงจรการเดินอยู่ข้างใน CharacterModel (ขึ้นกับ rig — ดู character/gait.ts)
  // และมันเปลี่ยนเฉพาะตอนเริ่มเดินกับหยุดเดินเท่านั้น
  const [walking, setWalking] = useState(false)

  useFrame((_, delta) => {
    const active = isActive()

    const m = move.current
    dir.current.set(
      (m.right ? 1 : 0) - (m.left ? 1 : 0) + touchMoveState.x,
      0,
      (m.backward ? 1 : 0) - (m.forward ? 1 : 0) + touchMoveState.z,
    )

    // บังคับเองชนะเสมอ: ปุ่มแรก (หรือการเขยิบจอยสติ๊ก) ทิ้งปลายทางที่คลิกไว้
    // ล่าสุด สองอย่างนี้จะได้ไม่แย่งร่างเดียวกัน
    if (dir.current.lengthSq() > 0.0001) {
      cancelClickMove()
    } else {
      const toClick = clickMoveDirection(positionRef.current.x, positionRef.current.z)
      // null แปลว่าจบการเดิน — ไม่ได้คลิกอะไรไว้ หรือถึงที่หมายแล้วและนี่คือ
      // ก้าวที่หยุด
      if (toClick) dir.current.set(toClick.x, 0, toClick.z)
      else cancelClickMove()
    }
    // ปุ่มที่กดค้างระหว่างสู้หรือระหว่างพอสต้องไม่ทำให้โมเดลย่ำเท้าอยู่กับที่
    // บรรทัดนี้จึงถามว่า "กำลังเดิน" ไม่ใช่แค่ "กำลังบังคับ"
    const moving = active && dir.current.lengthSq() > 0.0001
    if (moving !== walking) setWalking(moving)
    if (!active) return

    if (moving) {
      dir.current.normalize()
      const pos = positionRef.current
      const nextX = pos.x + dir.current.x * PLAYER_SPEED * delta
      const nextZ = pos.z + dir.current.z * PLAYER_SPEED * delta

      // ยืนอยู่ในที่ที่ canStandAt() ปฏิเสธจะทำให้ทุกก้าวผิดกติกาและติดแหง็ก
      // ถ้าเกิดขึ้นจริง (จุดเกิดที่เขียนไว้ชิดกำแพง) ให้ถอยไปใช้เกณฑ์ที่หลวมกว่า
      // จนกว่าจะเดินพ้นขอบมาได้ เกณฑ์สำรองนั้นยังปฏิเสธการเข้าไปในกล่องกำแพงจริง
      // — ตัดออกแค่ระยะเผื่อรอบตัว — การกู้ตัวเองจากที่แย่ ๆ จึงไม่มีทางกลายเป็น
      // การเดินทะลุกำแพง
      const clear = canStandAt(pos.x, pos.z, regions, walls)
      const allowed = (x: number, z: number) =>
        clear
          ? canStandAt(x, z, regions, walls)
          : isWalkable(x, z, regions) && !hitsWall(x, z, walls, 0)

      // ทีละแกน การวิ่งชนกำแพงเฉียง ๆ จะได้ไถลไปตามผนังแทนที่จะหยุดนิ่ง
      const steppedX = allowed(nextX, pos.z)
      if (steppedX) pos.x = nextX
      const steppedZ = allowed(pos.x, nextZ)
      if (steppedZ) pos.z = nextZ

      // การเดินตามคลิกที่ขยับไม่ได้สักแกนคือการติดอยู่กับอะไรสักอย่าง มุมห้อง
      // ไม่มาลงเอยตรงนี้แล้ว เพราะการคลิกถูกหาทางอ้อมกำแพงกับของในฉากไว้ก่อน
      // เริ่มเดิน (pathfind.ts) ที่เหลือคือเคสที่เส้นทางไม่อาจรู้ได้ ปล่อยให้เลิก
      // ดีกว่าบดกำแพงไปเรื่อย ๆ การไถลตามผนังไม่กระทบ เพราะนั่นยังขยับได้หนึ่งแกน
      if (!steppedX && !steppedZ) cancelClickMove()

      facing.current = Math.atan2(dir.current.x, dir.current.z)
    }

    const root = rootRef.current
    if (!root) return
    root.position.set(positionRef.current.x, positionRef.current.y, positionRef.current.z)
    root.rotation.y = THREE.MathUtils.lerp(root.rotation.y, facing.current, 0.2)
  })

  return walking
}
