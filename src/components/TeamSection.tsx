import { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { supabase, type Teacher } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';
import { getQualificationLabels } from '@/lib/teacherFields';
import { TeacherAvatar } from '@/components/TeacherAvatar';

export function TeamSection({ storeId, teacherId }: { storeId: string; teacherId: string | null }) {
  const { t } = useI18n();
  const [teachers, setTeachers] = useState<Teacher[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!teacherId) {
        setTeachers([]);
        return;
      }
      const { data, error } = await supabase
        .from('teachers')
        .select('*')
        .eq('store_id', storeId)
        .eq('id', teacherId)
        .eq('status', 'published')
        .order('created_at', { ascending: true });
      if (cancelled) return;
      if (error) {
        console.error('Error fetching teachers:', error);
        setTeachers([]);
        return;
      }
      setTeachers((data ?? []) as Teacher[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [storeId, teacherId]);

  if (teachers.length === 0) return null;

  return (
    <div className="mb-6">
      <h3 className="text-lg font-bold text-stone-900 mb-3 flex items-center gap-2">
        <GraduationCap className="w-5 h-5 text-stone-400" />
        {t('teachers.meetTeachers')}
      </h3>
      <div className="grid grid-cols-1 gap-4">
        {teachers.map((teacher) => {
          const qualifications = getQualificationLabels(teacher.academic_status, t, teacher.other_qualification, teacher.martial_arts_rank);
          return (
          <div key={teacher.id} className="bg-white rounded-2xl border border-stone-200 p-4 flex gap-4">
            <TeacherAvatar name={teacher.name} photoUrl={teacher.photo_url} style={teacher.avatar_style} className="h-14 w-14 flex-shrink-0" />
            <div className="min-w-0 flex-1">
              <h4 className="font-bold text-stone-900 truncate">{teacher.name}</h4>
              {qualifications.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label={t('teachers.qualifications')}>
                  {qualifications.map((qualification, index) => (
                    <li key={`${qualification}-${index}`} className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
                      {qualification}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-stone-500 mt-1">
                {t('teachers.experienceYears', { n: teacher.experience_years })} · {teacher.age_max !== null ? t('teachers.ageRange', { min: teacher.age_min, max: teacher.age_max }) : t('teachers.agePlus', { min: teacher.age_min })}
              </p>
              {teacher.experience && (
                <p className="text-sm text-stone-600 mt-2 leading-relaxed">{teacher.experience}</p>
              )}
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}
