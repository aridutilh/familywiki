/**
 * The kinds of document in documents.json and their names. Any other kind is shown as written ("land-deed" reads
 * "Land deed"), so a family can use its own.
 */
const KINDS: Record<string, [string, string]> = {
  'civil-register': ['Civil register', 'Civil registers'],
  civil: ['Civil register', 'Civil registers'],
  'parish-register': ['Parish register', 'Parish registers'],
  military: ['Army register', 'Army registers'],
  census: ['Census', 'Censuses'],
  newspaper: ['Newspaper', 'Newspapers'],
  directory: ['City directory', 'City directories'],
  manifest: ['Ship manifest', 'Ship manifests'],
  grave: ['Gravestone', 'Gravestones'],
  citizenship: ['Citizenship paper', 'Citizenship papers'],
  'draft-card': ['Draft card', 'Draft cards'],
  letter: ['Letter', 'Letters'],
  photo: ['Photograph', 'Photographs'],
  yearbook: ['Yearbook', 'Yearbooks'],
  other: ['Document', 'Other documents'],
}
const words = (k: string) => k.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase())
export const kindLabel = (k: string) => KINDS[k]?.[0] || (k ? words(k) : 'Document')
export const kindPlural = (k: string) => KINDS[k]?.[1] || (k ? `${words(k)}s` : 'Other documents')
