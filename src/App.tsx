import { lazy, Suspense, useState } from 'react'
import { TokenGate } from '@/components/TokenGate'
import { isAnimationLab } from '@/lib/labRoute'
import { readMapboxToken } from '@/lib/mapbox'

const Explorer = lazy(() =>
  import('@/components/Explorer').then((module) => ({ default: module.Explorer })),
)

const SliderLab = lazy(() =>
  import('@/components/SliderLab').then((module) => ({ default: module.SliderLab })),
)

const QuestionLab = lazy(() =>
  import('@/components/QuestionLab').then((module) => ({ default: module.QuestionLab })),
)

const ExpertTeamLab = lazy(() =>
  import('@/components/ExpertTeamLab').then((module) => ({ default: module.ExpertTeamLab })),
)

const WardsLab = lazy(() =>
  import('@/components/WardsLab').then((module) => ({ default: module.WardsLab })),
)

const ThreeDLab = lazy(() =>
  import('@/components/ThreeDLab').then((module) => ({ default: module.ThreeDLab })),
)

const ThreeDLab2 = lazy(() =>
  import('@/components/ThreeDLab2').then((module) => ({ default: module.ThreeDLab2 })),
)

const ReportChatLab = lazy(() =>
  import('@/components/reportchat/ReportChatLab').then((module) => ({ default: module.ReportChatLab })),
)

const AnimationLab = lazy(() =>
  import('@/components/AnimationLab').then((module) => ({ default: module.AnimationLab })),
)

export default function App() {
  const lab = isAnimationLab()
  const sliderLab =
    window.location.pathname.toLowerCase().includes('slider-lab') ||
    new URLSearchParams(window.location.search).get('page') === 'slider-lab'
  const questionLab =
    window.location.pathname.toLowerCase().includes('question-lab') ||
    new URLSearchParams(window.location.search).get('page') === 'question-lab'
  const expertTeamLab =
    window.location.pathname.toLowerCase().includes('expert-team-lab') ||
    new URLSearchParams(window.location.search).get('page') === 'expert-team-lab'
  const wardsLab =
    window.location.pathname.toLowerCase().includes('wards-lab') ||
    new URLSearchParams(window.location.search).get('page') === 'wards-lab'
  const params = new URLSearchParams(window.location.search)
  const threeDLab = params.get('lab') === '3d' || params.get('page') === '3d-lab'
  const threeDLab2 = params.get('lab') === '3d2' || params.get('lab') === 'google3d' || params.get('lab') === 'blender3d'
  const reportChat = params.get('lab') === 'report-chat'
  const token = readMapboxToken()
  const [rejected, setRejected] = useState(false)

  if (reportChat) {
    return (
      <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-paper text-sm text-mist">Opening the report chat…</div>}>
        <ReportChatLab />
      </Suspense>
    )
  }

  if (threeDLab2) {
    const only = params.get('lab') === 'google3d' ? 'google' : params.get('lab') === 'blender3d' ? 'blender' : undefined
    return (
      <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-[#0f1216] text-sm text-[#f0ebe3]">Opening the 3D lab…</div>}>
        <ThreeDLab2 only={only} />
      </Suspense>
    )
  }

  if (threeDLab) {
    return (
      <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-paper text-sm text-mist">Opening the lab…</div>}>
        <ThreeDLab />
      </Suspense>
    )
  }

  if (wardsLab) {
    return (
      <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-paper text-sm text-mist">Opening the lab…</div>}>
        <WardsLab />
      </Suspense>
    )
  }

  if (expertTeamLab) {
    return (
      <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-paper text-sm text-mist">Opening the lab…</div>}>
        <ExpertTeamLab />
      </Suspense>
    )
  }

  if (questionLab) {
    return (
      <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-paper text-sm text-mist">Opening the lab…</div>}>
        <QuestionLab />
      </Suspense>
    )
  }

  if (sliderLab) {
    return (
      <Suspense fallback={<div className="grid min-h-dvh place-items-center bg-paper text-sm text-mist">Opening the lab…</div>}>
        <SliderLab />
      </Suspense>
    )
  }

  if (lab) {
    return (
      <Suspense
        fallback={
          <div className="grid min-h-dvh place-items-center bg-paper text-sm text-mist">
            Opening the lab…
          </div>
        }
      >
        <AnimationLab />
      </Suspense>
    )
  }

  if (!token) return <TokenGate reason="missing" />
  if (rejected) return <TokenGate reason="rejected" />

  return (
    <Suspense
      fallback={
        <div className="grid h-dvh place-items-center bg-[#0c0e12] text-sm text-[#f0ebe3]">
          Drawing London…
        </div>
      }
    >
      <Explorer token={token} onTokenError={() => setRejected(true)} />
    </Suspense>
  )
}
