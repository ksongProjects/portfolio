import type { Metadata } from 'next'
import { DeleteForm } from '@/features/puddle-kings/components/delete-form'
import { LegalPage, Part } from '@/features/puddle-kings/components/legal-page'

export const metadata: Metadata = {
  title: { absolute: 'Delete your account | Puddle Kings' },
  description: 'How to delete your Puddle Kings account and the data stored with it, in the app or on this page.',
}

/** Google Play links to this page. People have to be able to ask here without the app. */
export default function DeleteAccountRoute() {
  return (
    <LegalPage
      page="delete"
      short={
        <p>
          <strong>Summary:</strong> you can delete your Puddle Kings account and its data in the app at once, or ask us to do it with the form below.
        </p>
      }
    >
      <Part title="In the app">
        <ol style={{ paddingLeft: '1.3em', margin: '0 0 10px', listStyle: 'decimal' }}>
          <li>Open Puddle Kings and tap your level at the top of the main page.</li>
          <li>Under &ldquo;Account&rdquo;, tap &ldquo;Delete my data&rdquo; and confirm.</li>
        </ol>
        <p>This takes effect immediately, on all of your phones, and cannot be undone.</p>
      </Part>

      <Part title="Without the app">
        <p>Send us this form. We will reply by email, and may ask a question to make sure that the account is yours. We use your email address only for this request.</p>
        <DeleteForm />
      </Part>

      <Part title="What is deleted">
        <ul>
          <li>Your progress: experience, gold, crystals, gear, hats, outfits, traits, stars, units and your record of daily rewards.</li>
          <li>Your display name, your results, your list of recent matches and your leaderboard entries.</li>
          <li>Your display name in the lists of recent matches of other players.</li>
          <li>Error reports and usage data, and your results from the Hydrochamber, if you agreed to share them.</li>
          <li>The record of when you agreed to share them.</li>
          <li>The link to your Google or Apple account.</li>
        </ul>
      </Part>

      <Part title="What may be kept">
        <ul>
          <li>Backups of the database may contain a copy until they are replaced.</li>
          <li>Support requests, including this one, are kept until they are no longer needed. We delete them earlier if you ask us to.</li>
          <li>Daily totals, such as the number of matches played, contain no information about individual players.</li>
          <li>If you played as a guest, only the key on your phone identifies you. Without it, we may be unable to determine which progress is yours. In that case, please use the app.</li>
        </ul>
      </Part>
    </LegalPage>
  )
}
