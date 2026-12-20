const photoFields = ['image_url', 'photo_url_1', 'photo_url_2', 'photo_url_3', 'photo_url_4'] as const;
export type PhotoField = typeof photoFields[number];
export function isPhotoField(field: string): field is PhotoField {
  return (photoFields as readonly string[]).includes(field);
}
