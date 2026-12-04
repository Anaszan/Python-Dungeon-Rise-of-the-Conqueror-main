-- หอเชิดชูเกียรติ (Virtual Hall of Fame)
--
-- ห้องจัดแสดงที่เดินดูได้ สำหรับคนที่พิชิตดันเจี้ยนไพทอนจนจบ แต่ละคนได้แผ่นป้าย
-- ของตัวเองพร้อมรูปปั้นตัวละครที่เคยใช้เล่น
--
-- ทำไมเป็นตารางแยก ไม่ใช่อ่านจาก scores ตรง ๆ:
--   1. ใส่คนที่ไม่มีบัญชีในระบบได้ — อาจารย์ รุ่นพี่ คนที่พิชิตตั้งแต่ก่อนมีเกมนี้
--      (user_id เป็น null ได้ ทุกอย่างที่เหลือกรอกเอง)
--   2. คำยกย่องเป็นข้อความที่คนเขียน ไม่ใช่ตัวเลขที่คำนวณได้
--   3. ลำดับการจัดวางในห้องเป็นเรื่องของคนจัด ไม่ใช่ของ ORDER BY
-- ส่วนการดึงผู้พิชิตจาก scores เข้ามาอัตโนมัติยังทำได้ ดู admin_sync_hall_from_scores()
--
-- RLS: อ่านได้ทุกคน (รวมคนที่ยังไม่ล็อกอิน — หอเกียรติยศที่ต้องล็อกอินก่อนถึงจะดูได้
-- ก็ไม่ใช่หอเกียรติยศ) เขียนได้เฉพาะแอดมินผ่านฟังก์ชัน SECURITY DEFINER ข้างล่าง
-- เหมือนทุกอย่างในไฟล์ 014 — ไม่มี policy ให้เขียนเลย การซ่อนปุ่มไม่ใช่กำแพง
--
-- รันซ้ำได้

create table if not exists public.hall_of_fame (
  id uuid primary key default gen_random_uuid(),
  -- ผูกกับบัญชีจริงถ้ามี ลบบัญชีแล้วป้ายยังอยู่ (set null) เพราะเกียรติที่ได้มา
  -- ไม่ได้หายไปพร้อมบัญชี
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null,
  character_name text,
  -- ตำแหน่งบนป้าย เช่น 'ผู้พิชิตคนแรก', 'จอมเวทแห่งลูป'
  title text,
  -- คำยกย่อง ข้อความยาวที่ขึ้นตอนคลิกดูป้าย
  tribute text,
  -- รูปปั้นหน้าป้ายใช้ค่าพวกนี้วาด ชุดเดียวกับ AppearanceChoice ฝั่งเกม
  character_class text check (character_class in ('warrior', 'cleric', 'wizard', 'rogue')),
  gender text check (gender in ('male', 'female')),
  skin_color text,
  shirt_color text,
  monsters_defeated int,
  completed_at timestamptz,
  -- ลำดับการจัดวางในห้อง น้อยมาก่อน เท่ากันค่อยเรียงตาม completed_at
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- บัญชีหนึ่งมีป้ายได้ป้ายเดียว แต่ป้ายที่ไม่ผูกบัญชี (user_id null) มีกี่อันก็ได้
-- unique index ธรรมดาปล่อย null ซ้ำได้อยู่แล้ว จึงไม่ต้องมีเงื่อนไขเพิ่ม
create unique index if not exists hall_of_fame_user_id_key
  on public.hall_of_fame (user_id)
  where user_id is not null;

alter table public.hall_of_fame enable row level security;

drop policy if exists "hall of fame is viewable by everyone" on public.hall_of_fame;
create policy "hall of fame is viewable by everyone"
  on public.hall_of_fame for select
  using (true);

-- ---------------------------------------------------------------------------
-- แอดมิน: เพิ่ม / แก้ไข / ลบ
-- ---------------------------------------------------------------------------

-- p_id เป็น null = เพิ่มใหม่, มีค่า = แก้ของเดิม คืน id ที่ได้กลับไป
create or replace function public.admin_upsert_honoree(
  p_id uuid,
  p_display_name text,
  p_character_name text default null,
  p_title text default null,
  p_tribute text default null,
  p_character_class text default null,
  p_gender text default null,
  p_skin_color text default null,
  p_shirt_color text default null,
  p_monsters_defeated int default null,
  p_sort_order int default 0,
  p_user_id uuid default null
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_id uuid;
  v_name text := btrim(p_display_name);
begin
  if not public.is_admin() then
    raise exception 'admin privileges required' using errcode = '42501';
  end if;
  if v_name is null or v_name = '' then
    raise exception 'ต้องมีชื่อผู้ได้รับเกียรติ' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.hall_of_fame (
      user_id, display_name, character_name, title, tribute,
      character_class, gender, skin_color, shirt_color,
      monsters_defeated, sort_order
    )
    values (
      p_user_id, v_name, p_character_name, p_title, p_tribute,
      p_character_class, p_gender, p_skin_color, p_shirt_color,
      p_monsters_defeated, coalesce(p_sort_order, 0)
    )
    returning id into v_id;
  else
    update public.hall_of_fame
    set user_id = p_user_id,
        display_name = v_name,
        character_name = p_character_name,
        title = p_title,
        tribute = p_tribute,
        character_class = p_character_class,
        gender = p_gender,
        skin_color = p_skin_color,
        shirt_color = p_shirt_color,
        monsters_defeated = p_monsters_defeated,
        sort_order = coalesce(p_sort_order, 0),
        updated_at = now()
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception 'ไม่พบป้ายที่ต้องการแก้ไข' using errcode = '02000';
    end if;
  end if;

  return v_id;
end;
$$;

revoke all on function public.admin_upsert_honoree(uuid, text, text, text, text, text, text, text, text, int, int, uuid) from public;
grant execute on function public.admin_upsert_honoree(uuid, text, text, text, text, text, text, text, text, int, int, uuid) to authenticated;

create or replace function public.admin_delete_honoree(p_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'admin privileges required' using errcode = '42501';
  end if;
  delete from public.hall_of_fame where id = p_id;
end;
$$;

revoke all on function public.admin_delete_honoree(uuid) from public;
grant execute on function public.admin_delete_honoree(uuid) to authenticated;

-- ดึงทุกคนที่มีแถวใน scores (= พิชิตดันเจี้ยนจบแล้ว) เข้าหอเกียรติยศ
-- คนที่มีป้ายอยู่แล้วถูกข้าม ไม่ทับคำยกย่องที่แอดมินเขียนไว้เอง
-- คืนจำนวนป้ายที่เพิ่มเข้าไปจริง
create or replace function public.admin_sync_hall_from_scores()
returns int
language plpgsql
security definer set search_path = public
as $$
declare
  v_added int;
begin
  if not public.is_admin() then
    raise exception 'admin privileges required' using errcode = '42501';
  end if;

  with best as (
    select distinct on (sc.user_id)
      sc.user_id, sc.monsters_defeated, sc.completed_at
    from public.scores sc
    order by sc.user_id, sc.monsters_defeated desc, sc.completed_at asc
  ),
  inserted as (
    insert into public.hall_of_fame (
      user_id, display_name, character_name, title,
      character_class, gender, skin_color, shirt_color,
      monsters_defeated, completed_at, sort_order
    )
    select
      b.user_id,
      coalesce(p.display_name, gs.character_name, 'ผู้พิชิตนิรนาม'),
      gs.character_name,
      'ผู้พิชิตดันเจี้ยนไพทอน',
      gs.character_class,
      gs.gender,
      gs.skin_color,
      gs.shirt_color,
      b.monsters_defeated,
      b.completed_at,
      0
    from best b
    left join public.profiles p on p.id = b.user_id
    left join public.game_saves gs on gs.user_id = b.user_id
    where not exists (
      select 1 from public.hall_of_fame h where h.user_id = b.user_id
    )
    returning 1
  )
  select count(*)::int into v_added from inserted;

  return v_added;
end;
$$;

revoke all on function public.admin_sync_hall_from_scores() from public;
grant execute on function public.admin_sync_hall_from_scores() to authenticated;
