import { redirect } from 'next/navigation'

// The old post-login page. Kept so existing links and email redirects still work.
export default function OwnerPage() {
  redirect('/libraries')
}
