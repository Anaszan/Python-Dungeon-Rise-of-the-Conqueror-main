import { supabase } from '../lib/supabase'
import type { CharacterClass, CharacterGender } from '../character/characterOptions'

// คนหนึ่งคนในหอเชิดชูเกียรติ (ตาราง public.hall_of_fame — migration 016)
export type Honoree = {
  id: string
  userId: string | null
  displayName: string
  characterName: string | null
  title: string | null
  tribute: string | null
  characterClass: CharacterClass | null
  gender: CharacterGender | null
  skinColor: string | null
  shirtColor: string | null
  monstersDefeated: number | null
  completedAt: string | null
  sortOrder: number
}

type HonoreeRow = {
  id: string
  user_id: string | null
  display_name: string
  character_name: string | null
  title: string | null
  tribute: string | null
  character_class: string | null
  gender: string | null
  skin_color: string | null
  shirt_color: string | null
  monsters_defeated: number | null
  completed_at: string | null
  sort_order: number
}

function toHonoree(row: HonoreeRow): Honoree {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    characterName: row.character_name,
    title: row.title,
    tribute: row.tribute,
    characterClass: (row.character_class as CharacterClass | null) ?? null,
    gender: (row.gender as CharacterGender | null) ?? null,
    skinColor: row.skin_color,
    shirtColor: row.shirt_color,
    monstersDefeated: row.monsters_defeated,
    completedAt: row.completed_at,
    sortOrder: row.sort_order,
  }
}

// ทั้งหอ เรียงตามลำดับที่จะถูกวางในห้อง
//
// อ่านจากตารางตรง ๆ ไม่ผ่าน RPC เพราะอันนี้เป็นข้อมูลสาธารณะจริง ๆ — policy
// "hall of fame is viewable by everyone" คือสิ่งที่อนุญาต ไม่ใช่การที่โค้ดฝั่ง
// หน้าเว็บเลือกจะเรียก
export async function fetchHonorees(): Promise<Honoree[]> {
  const { data, error } = await supabase
    .from('hall_of_fame')
    .select(
      'id, user_id, display_name, character_name, title, tribute, character_class, gender, skin_color, shirt_color, monsters_defeated, completed_at, sort_order',
    )
    .order('sort_order', { ascending: true })
    .order('completed_at', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data as HonoreeRow[]).map(toHonoree)
}

export type HonoreeDraft = {
  id?: string | null
  displayName: string
  characterName?: string | null
  title?: string | null
  tribute?: string | null
  characterClass?: CharacterClass | null
  gender?: CharacterGender | null
  skinColor?: string | null
  shirtColor?: string | null
  monstersDefeated?: number | null
  sortOrder?: number
}

// เพิ่มหรือแก้ไขคนในหอ — ฝั่งเซิร์ฟเวอร์ถาม is_admin() ก่อนทุกครั้ง การที่
// หน้าเว็บเรียกได้ไม่ได้แปลว่าฐานข้อมูลจะยอม
export async function adminUpsertHonoree(draft: HonoreeDraft): Promise<string> {
  const { data, error } = await supabase.rpc('admin_upsert_honoree', {
    p_id: draft.id ?? null,
    p_display_name: draft.displayName,
    p_character_name: draft.characterName ?? null,
    p_title: draft.title ?? null,
    p_tribute: draft.tribute ?? null,
    p_character_class: draft.characterClass ?? null,
    p_gender: draft.gender ?? null,
    p_skin_color: draft.skinColor ?? null,
    p_shirt_color: draft.shirtColor ?? null,
    p_monsters_defeated: draft.monstersDefeated ?? null,
    p_sort_order: draft.sortOrder ?? 0,
  })
  if (error) throw error
  return data as string
}

export async function adminDeleteHonoree(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_honoree', { p_id: id })
  if (error) throw error
}

// ดึงทุกคนที่มีแถวใน scores (พิชิตเกมจบแล้ว) เข้าหอ คืนจำนวนที่เพิ่มเข้าไปจริง
export async function adminSyncHallFromScores(): Promise<number> {
  const { data, error } = await supabase.rpc('admin_sync_hall_from_scores')
  if (error) throw error
  return (data as number) ?? 0
}
