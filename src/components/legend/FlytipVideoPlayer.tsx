import { DelightVideoPlayer } from '@/components/legend/DelightVideoPlayer'
import { FLYTIP_DELIGHT_SRC } from '@/components/legend/flytipDelight'

/** @deprecated Prefer `DelightVideoPlayer` with a clip from `delightClips`. */
export function FlytipVideoPlayer({ announceMissing = false }: { announceMissing?: boolean }) {
  return <DelightVideoPlayer src={FLYTIP_DELIGHT_SRC} announceMissing={announceMissing} />
}
