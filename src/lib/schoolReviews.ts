import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type SchoolReview = {
  id: string;
  store_id: string;
  class_id: string | null;
  author_name: string;
  rating: number;
  comment: string | null;
  hidden: boolean;
  created_at: string;
  class: { title: string } | null;
};

type JoinedSchoolReview = Omit<SchoolReview, 'class'> & {
  class: SchoolReview['class'] | { title: string }[];
};

export function normalizeSchoolReviews(data: unknown): SchoolReview[] {
  return ((data ?? []) as JoinedSchoolReview[]).map((review) => ({
    ...review,
    class: Array.isArray(review.class) ? review.class[0] ?? null : review.class,
  }));
}

export function useSchoolReviews(admin: boolean) {
  const [reviews, setReviews] = useState<SchoolReview[]>([]);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    void supabase.from('school_reviews').select('id,store_id,class_id,author_name,rating,comment,hidden,created_at,class:classes!school_reviews_class_id_fkey(title)')
      .order('created_at', { ascending: false }).then(({ data, error }) => {
        if (!current) return;
        setFailed(Boolean(error));
        setLoaded(true);
        setReviews(normalizeSchoolReviews(data));
      });
    return () => { current = false; };
  }, [admin, refresh]);
  return { reviews, setReviews, failed, loaded, refreshReviews: () => setRefresh((value) => value + 1) };
}

