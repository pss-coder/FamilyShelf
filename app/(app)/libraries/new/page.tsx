import { LibraryNameForm } from '@/components/library/library-name-form'
import { PageHeader } from '@/components/library/page-header'
import { Card, CardContent } from '@/components/ui/card'

export default function NewLibraryPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Create a library"
        description="You'll be its owner. Next, you can invite your family."
        back={{ href: '/libraries', label: 'Your libraries' }}
      />
      <Card>
        <CardContent>
          <LibraryNameForm mode="create" />
        </CardContent>
      </Card>
    </div>
  )
}
