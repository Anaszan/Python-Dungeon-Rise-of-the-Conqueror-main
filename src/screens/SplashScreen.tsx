import { useEffect, useState } from 'react'

// หน้าเปิดเกม: ตรามหาวิทยาลัยค้างไว้สั้น ๆ แล้วจางหาย คลิกเพื่อข้ามได้
// แสดงครั้งเดียวต่อแท็บ (sessionStorage) จะได้ไม่โผล่ซ้ำตอน Google OAuth รีโหลดหน้า
const SEEN_KEY = 'splashSeen'
const HOLD_MS = 2600
const FADE_MS = 600

export function splashAlreadySeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1')
    } catch {
      // ไม่มี storage ก็แค่โชว์ซ้ำได้ ไม่เป็นไร
    }
    const hold = setTimeout(() => setLeaving(true), HOLD_MS)
    return () => clearTimeout(hold)
  }, [])

  useEffect(() => {
    if (!leaving) return
    const fade = setTimeout(onDone, FADE_MS)
    return () => clearTimeout(fade)
  }, [leaving, onDone])

  return (
    <div
      className={`splash-screen${leaving ? ' splash-leaving' : ''}`}
      onClick={() => setLeaving(true)}
      role="button"
      aria-label="ข้ามหน้าเปิด"
    >
      <img className="splash-logo" src="/rmutsv-logo.png" alt="ตรามหาวิทยาลัยเทคโนโลยีราชมงคลศรีวิชัย" />
      <p className="splash-title">มหาวิทยาลัยเทคโนโลยีราชมงคลศรีวิชัย</p>
      <p className="splash-sub">นำเสนอ</p>
    </div>
  )
}
