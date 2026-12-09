/**
 * CIT-7 · report-by-text mockup. Everything here is SIMULATED demo data.
 *
 * To drop in the real photo: put it in public/report-chat/ and change PHOTO_SRC (or open the
 * page with ?photo=/report-chat/your-file.jpg). The "Illustration" tag only shows for .svg files,
 * so it disappears by itself once a real photo is used. Same for CLEARED_SRC (the "it's gone" photo).
 */
const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)

export const PHOTO_SRC = q.get('photo') ?? '/report-chat/mattress-photo.svg'
export const CLEARED_SRC = q.get('cleared') ?? '/report-chat/pavement-cleared.svg'

export const isIllustration = (src: string) => /\.svg(\?|$)/i.test(src)

export const DEMO = {
  contact: 'Citizenry',
  userPhone: '+44 7700 900123',
  council: 'Croydon',
  councilAccount: 'croydon@citizenry.uk',
  reportId: 'r4821',
  replyAddress: 'croydon+r4821@citizenry.uk',
  ref: 'CR-6089147',
  place: 'Mitcham Road / Kingsley Road lights',
  placeLong: 'the Mitcham Road / Kingsley Road lights, near 109 Mitcham Rd',
  ward: 'Broad Green',
  lat: 51.3852,
  lon: -0.1172,
  mapLink: '/?area=Croydon&ward=Broad%20Green&tab=wards',
}

