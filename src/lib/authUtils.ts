import { BookOpen, Heart, Music, Star, UserRound } from 'lucide-react';

export const MIN_PASSWORD_LENGTH = 8;
const PASSWORD_REQUIREMENTS = [/\p{Nd}/u, /[\p{P}\p{S}]/u];

export function isStrongPassword(password: string) {
  return [...password].length >= MIN_PASSWORD_LENGTH && PASSWORD_REQUIREMENTS.every((rule) => rule.test(password));
}

export const PROFILE_AVATARS = [
  { id: 'person', label: 'student.avatarPerson', Icon: UserRound },
  { id: 'star', label: 'student.avatarStar', Icon: Star },
  { id: 'music', label: 'student.avatarMusic', Icon: Music },
  { id: 'book', label: 'student.avatarBook', Icon: BookOpen },
  { id: 'heart', label: 'student.avatarHeart', Icon: Heart },
] as const;

export function profileAvatar(id: unknown) {
  return PROFILE_AVATARS.find((avatar) => avatar.id === id) ?? PROFILE_AVATARS[0];
}

