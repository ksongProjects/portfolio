import type { Metadata } from 'next'
import Link from 'next/link'
import { Contact, LegalPage, Part } from '@/features/puddle-kings/components/legal-page'

export const metadata: Metadata = {
  title: { absolute: 'Privacy policy | Puddle Kings' },
  description: 'What data Puddle Kings processes, for what purpose and for how long, and how to have it deleted.',
}

// It has to say what the game really does. Compare it with mini-games-server (accounts.js, arcade-profiles.js, wave-records.js, support.js, stats.js, chamber.js) when that changes.
export default function PrivacyRoute() {
  return (
    <LegalPage
      page="privacy"
      short={
        <p>
          <strong>Summary:</strong> we store your game progress and the display name you choose. We do not ask for your real name, and you only provide an email address if you would like a reply from support.
          With your permission, we also collect error reports and usage data to fix problems and improve the game, and, if you agree to that separately, the results of your tests in the Hydrochamber. There is no advertising, we do not track you across other apps or websites, and we never
          sell your data. You can delete your data in the app at any time.
        </p>
      }
    >
      <Part title="Who we are">
        <p>
          Puddle Kings (&ldquo;the game&rdquo;) is made by ksongProjects (&ldquo;we&rdquo;, &ldquo;us&rdquo;), who are responsible for processing the data described below. You can contact us through
          &ldquo;Contact support&rdquo; in the settings of the game, or at <Contact />.
        </p>
      </Part>

      <Part title="Data we need to provide the game">
        <ul>
          <li>
            <strong>Player identifier.</strong> Your phone creates a random key the first time you play. Our server stores only a fingerprint (hash) of this key, which links your progress to you.
          </li>
          <li>
            <strong>Game progress.</strong> Experience, gold, crystals, gear, hats, outfits, traits, stars, your units and the job they are on, gifts received, on how many days you
            took a daily reward and the date of the last one, and your results in the weekly challenge, the jobs
            of the army and other modes, including dates. We also store how many matches of each kind you have played and won, your knockouts, time played and gold earned, and your last 20 matches with their
            date, length and result, and what each player in them used and did. You can see these in the app under My info.
          </li>
          <li>
            <strong>Display name.</strong> The name you choose is visible to other players in rooms, in matches and on leaderboards. Players who were in a match with you can also see your name, gear, look, level and
            results of that match later, in their list of recent matches. Please do not use your real name.
          </li>
          <li>
            <strong>Your permissions.</strong> If you agree to share usage data or to the recording in the Hydrochamber, we store the date and the version of the text you agreed to, so that we can show that you
            agreed. We delete this when you withdraw the permission.
          </li>
          <li>
            <strong>Sign-in (optional).</strong> If you sign in, Google or Apple provides an identifier for your account. We store a fingerprint of it and which of the two providers you used. We do not
            request your name or email address from them, and we never receive your password.
          </li>
          <li>
            <strong>Support requests.</strong>{' '}&ldquo;Contact support&rdquo; sends us your message, the version of the game, the operating system of your phone and its version, and your email address if
            you enter one. We receive it as an email and use it to respond to you and to improve the game.
          </li>
        </ul>
        <p>We need this data to provide the game to you, including your progress, the leaderboards and the use of a second phone.</p>
      </Part>

      <Part id="usage-data" title="Error reports and usage data (optional)">
        <p>
          The app asks for your permission before you play for the first time. If you agree, we collect error reports and usage data in order to fix problems, to balance levels and to improve the game. We do
          not use them for any other purpose. If you decline, we do not collect them, and everything in the game remains available to you except the Hydrochamber, which is described below. Versions of the app that do not ask for permission do not send this data.
          It consists of:
        </p>
        <ul>
          <li>
            <strong>Match data.</strong> Mode and level, result, whether you left early, duration, weapon, upgrades, traits, hat and outfit, the number of shots, dashes, emojis and pauses, items collected, rewards, waiting times, and
            where in the level and by which opponent you were knocked out.
          </li>
          <li>
            <strong>Shop activity.</strong> Items you buy, equip or learn, daily rewards you take, and items you select but cannot yet obtain.
          </li>
          <li>
            <strong>App usage.</strong> When you open the app, which screens you view and for how long, whether clips are watched or skipped, the use of certain buttons, and changes to settings. This does
            not include text you enter or your display name.
          </li>
          <li>
            <strong>Performance and error reports.</strong> Frame rate, server response time, connection failures and error messages, together with the version of the game, the model, operating system and
            screen size of your phone, and its language and time zone.
          </li>
        </ul>
        <p>
          This data is stored under your player identifier. It does not contain your name, email address, IP address, location or an advertising identifier, and we do not combine it with data from third
          parties. You can withdraw your permission at any time by turning off &ldquo;Share error reports and usage data&rdquo; in the settings. We then stop collecting this data and delete what has already
          been collected, including your results from the Hydrochamber.
        </p>
      </Part>

      <Part id="hydrochamber" title="The Hydrochamber (optional)">
        <p>
          The Hydrochamber is a room in the app where you can try weapons, upgrades and other items on dummies and measure them. We built it to balance the game, and it only works with the results. It therefore opens
          only if you share error reports and usage data and, in addition, agree to the recording in the Hydrochamber. We ask for this separately, the first time you open it. Agreeing to one never counts as agreeing to
          the other. If you decline, nothing else in the game changes. We record:
        </p>
        <ul>
          <li>
            <strong>The builds you test.</strong> Weapon, upgrades, traits and items chosen there, the kind of dummy, its distance, and the version of the game.
          </li>
          <li>
            <strong>The measured results.</strong> For example the time to soak a dummy, hearts and shots per second, and how many shots hit, when the game measures a build and when you try it yourself.
          </li>
        </ul>
        <p>
          We use this only to balance weapons, upgrades, traits and items. It is stored under your player identifier in the same way as usage data. You can withdraw your permission at any time by turning off
          &ldquo;Record my tests in the Hydrochamber&rdquo; in the settings. The Hydrochamber then closes, and we delete the results recorded so far.
        </p>
      </Part>

      <Part title="Data we process only temporarily">
        <ul>
          <li>
            <strong>Emojis.</strong> Emojis you select in a match are shown to the other participants and are not stored. There is no text or voice chat.
          </li>
          <li>
            <strong>IP address.</strong> Our server needs your IP address to respond to your device, and counts connections and requests from it to protect the game against misuse. We do not store it with your
            progress. The companies that host the game may keep it in their technical logs for a limited time.
          </li>
        </ul>
      </Part>

      <Part title="Data stored on your phone">
        <p>
          Your settings and your random key are stored on your phone. On an iPhone, the key may remain after the app has been removed, so your progress may return when you install the game again. The game does
          not access your location, contacts, camera or microphone.
        </p>
      </Part>

      <Part title="Service providers and other recipients">
        <ul>
          <li>Companies that host the game server, its database and this website for us. They process data only on our behalf, and may do so in a country other than yours.</li>
          <li>Resend, which delivers support requests to us, and the provider of our mailbox.</li>
          <li>Google or Apple, if you sign in with them, and the store from which you obtained the game. Their own privacy policies apply to their processing.</li>
        </ul>
        <p>We do not sell data or share it for advertising. We disclose data to authorities only where the law requires us to do so.</p>
      </Part>

      <Part title="The browser demo and this website">
        <p>
          The demo stores your settings in your browser and does not store any progress. This website uses Vercel Analytics and Speed Insights to count visits and to measure loading times. These services do not
          use cookies.
        </p>
      </Part>

      <Part title="How long we keep data">
        <ul>
          <li>
            <strong>Game progress</strong> is kept until you delete it, so that it is still available after a long break.
          </li>
          <li>
            <strong>Support requests</strong> are kept for as long as we need them to assist you and to improve the game.
          </li>
          <li>
            <strong>Error reports, usage data and results from the Hydrochamber</strong> are deleted after 90 days. After that we keep only daily totals, such as the number of matches played, which contain no information about individual
            players.
          </li>
        </ul>
      </Part>

      <Part id="delete" title="How to delete your data">
        <ol style={{ paddingLeft: '1.3em', margin: '0 0 10px', listStyle: 'decimal' }}>
          <li>Open Puddle Kings and tap your level at the top of the main page.</li>
          <li>Under &ldquo;Account&rdquo;, tap &ldquo;Delete my data&rdquo; and confirm.</li>
        </ol>
        <p>
          This immediately deletes your progress, your results, your leaderboard entries, your usage data, your results from the Hydrochamber, your permissions and the link to Google or Apple, on all of your phones. It cannot be undone. Backups of the database may
          contain a copy until they are replaced. Support requests are not included: please contact us, and we will delete those as well. If you no longer have the app, use the form to{' '}
          <Link href="/puddle-kings/delete-account">delete your account</Link>. If you play
          as a guest, we can identify you only by the key on your phone. Without it, we may be unable to determine which progress is yours.
        </p>
      </Part>

      <Part title="Your rights">
        <p>
          Depending on where you live, you may have the right to access your data, to receive a copy of it, to have it corrected or deleted, to object to its processing, and to withdraw your permission at any time.
          Please contact us to exercise these rights. You may also lodge a complaint with your local data protection authority.
        </p>
      </Part>

      <Part title="Children">
        <p>
          Puddle Kings is intended for players aged 13 and over, because it involves online play with others and stores progress under a player identifier. We do not knowingly collect data from children under 13. If
          you believe that a child under 13 is using the game, please contact us and we will delete the data.
        </p>
      </Part>

      <Part title="Changes to this policy">
        <p>If the way we process data changes, we will update this page and the date at the top.</p>
      </Part>
    </LegalPage>
  )
}
