import BackButton from '@/components/lectures/BackButton'
import ChanukahPageHeader from '@/components/chanukah/ChanukahPageHeader'
import { CHANUKAH_NODES } from '@/lib/chanukah'
import { getNodeLectures } from '@/lib/parsha-server'
import { getMyShiurimData } from '@/lib/my-shiurim-server'
import ParshaShiurim from '@/components/lectures/ParshaShiurim'

export const metadata = { title: 'Chanukah shiurim · YBT Shiurim' }

// Per-request: the header reads the current night of Chanukah.
export const dynamic = 'force-dynamic'

export default async function ChanukahPage() {
  const { user } = await getMyShiurimData()
  const sections = CHANUKAH_NODES
    .map(n => ({ ...n, lectures: getNodeLectures(n) }))
    .filter(s => s.lectures.length > 0)

  return (
    <div className="px-4 py-6 sm:p-8 max-w-4xl mx-auto">
      <div className="mb-2"><BackButton href="/" /></div>
      <ChanukahPageHeader />
      <ParshaShiurim
        sections={sections}
        userId={user?.id ?? null}
        allLabel="All"
        groupLabel="Chanukah topic"
        emptyText="No Chanukah shiurim yet."
      />
    </div>
  )
}
