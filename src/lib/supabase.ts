import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(url, key);

export type Session = {
  id: string;
  user_id: string;
  created_at: string;
  completed_at: string | null;
  day_label: string | null;
  last_etapa: number | null;
  last_phase: string | null;
};

export type Response = {
  id: string;
  session_id: string;
  stage_name: string;
  stage_key: string;
  question: string | null;
  transcript: string | null;
  created_at: string;
};

const MEDITATION_IDX_KEY = "mentor-v4-meditation-idx";
const LESSON_IDX_KEY = "mentor-v4-lesson-idx";

export async function syncProgressionFromDB(): Promise<void> {
  try {
    const { data } = await supabase
      .from("user_progress")
      .select("meditation_idx, lesson_idx")
      .eq("user_id", "joao")
      .single();
    if (!data) return;
    localStorage.setItem(MEDITATION_IDX_KEY, String(data.meditation_idx));
    localStorage.setItem(LESSON_IDX_KEY, String(data.lesson_idx));
  } catch { /* ok */ }
}

export async function saveProgressionToDB(meditationIdx: number, lessonIdx: number): Promise<void> {
  try {
    await supabase.from("user_progress").upsert({
      user_id: "joao",
      meditation_idx: meditationIdx,
      lesson_idx: lessonIdx,
      updated_at: new Date().toISOString(),
    });
  } catch { /* ok */ }
}
