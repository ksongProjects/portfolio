import type { Metadata } from 'next'
import Link from 'next/link'
import { Contact, LegalPage, Part } from '@/features/puddle-kings/components/legal-page'

export const metadata: Metadata = {
  title: { absolute: 'Terms of use | Puddle Kings' },
  description: 'The terms that apply when you play Puddle Kings, including the minimum age and your rights and obligations.',
}

export default function TermsRoute() {
  return (
    <LegalPage
      page="terms"
      short={
        <p>
          <strong>Summary:</strong> Puddle Kings is intended for players aged 13 and over. Please play fairly and treat others with respect. The game is still in development and may change.
        </p>
      }
    >
      <Part title="1. Scope of these terms">
        <p>
          These terms are an agreement between you and ksongProjects (&ldquo;we&rdquo;, &ldquo;us&rdquo;) about the game Puddle Kings: the app, its demo in the browser and the server behind them (&ldquo;the
          game&rdquo;). The app asks you to agree to them before you play for the first time. By playing the game, you accept these terms. If you do not agree with them, please do not use the game.
        </p>
      </Part>

      <Part id="age" title="2. Minimum age">
        <p>
          <strong>The game is intended for players aged 13 and over.</strong> If you are under the age of majority where you live, a parent or guardian must read and agree to these terms with you.
        </p>
        <ul>
          <li>Mild cartoon violence: characters knock each other out with water bombs. There is no blood and there are no realistic weapons.</li>
          <li>Online play with other players. There is no text or voice chat, only a selection of emojis. We do not review the display names that players choose.</li>
          <li>No advertising, no gambling, and no purchases with real money.</li>
        </ul>
        <p>This is our own recommendation. App stores may display a separate rating for your country.</p>
      </Part>

      <Part title="3. Licence">
        <p>
          We grant you a personal, non-exclusive, non-transferable licence to play the game for your own enjoyment. It is licensed to you, not sold. You may create and publish videos, streams, images and
          reviews of the game, and earn money from them.
        </p>
      </Part>

      <Part title="4. Rules of conduct">
        <p>You may not:</p>
        <ul>
          <li>use a display name that insults, threatens or harasses others, or that contains hate speech, sexual content, spam or unlawful content</li>
          <li>use a display name that discloses private information about yourself or others</li>
          <li>cheat, use bots or modified versions of the game, or exploit errors to the detriment of others</li>
          <li>attack or overload the server, or attempt to access the data of other players</li>
          <li>sell or redistribute the game, or extract images, sounds or code from it for use elsewhere</li>
        </ul>
        <p>Rights granted to you by the law where you live are not affected. To report a player, write to us at <Contact />.</p>
      </Part>

      <Part title="5. Your progress and account">
        <p>
          You can play as a guest, or connect Google or Apple to keep your progress on another phone. Gold, gear and all other items in the game have no monetary value and cannot be sold or
          exchanged outside the game. The data we store about you is described in the <Link href="/puddle-kings/privacy">privacy policy</Link>, together with{' '}
          <Link href="/puddle-kings/privacy#delete">how to delete it</Link>.
        </p>
      </Part>

      <Part title="6. Availability and changes">
        <p>
          The game is still in development. It may contain errors, the server may be temporarily unavailable, and updates may change or remove features. Progress may be lost. We do not guarantee
          updates, support or a final version, and we may discontinue the game.
        </p>
      </Part>

      <Part title="7. Violations">
        <p>If you seriously or repeatedly violate these terms, we may remove your display name or results, or suspend your access to the game.</p>
      </Part>

      <Part title="8. Intellectual property">
        <p>The game is owned by ksongProjects and by those who have licensed parts of it to us. Third-party fonts, music and code are subject to their own licences.</p>
      </Part>

      <Part title="9. Warranty and liability">
        <p>
          As far as the law allows, the game is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranty of any kind, and we are not liable for indirect or consequential damages, or for
          lost data, arising from the use of the game or the inability to use it.
        </p>
        <p>Nothing in these terms excludes liability that cannot be excluded by law, or limits the rights you have as a consumer where you live.</p>
      </Part>

      <Part title="10. App stores">
        <p>
          If you obtained the game from the App Store or Google Play, these terms are between you and us, not Apple or Google. They are not obliged to provide support for the game and are not responsible for it.
          The terms of the store also apply. Apple and its subsidiaries may rely on these terms and enforce them against you.
        </p>
      </Part>

      <Part title="11. Final provisions">
        <p>
          You may end this agreement at any time by deleting your data and removing the game. If any part of these terms is invalid, the remaining parts stay in effect. When we change these terms, we update the date at the top. If you have
          questions, write to us at <Contact />.
        </p>
      </Part>
    </LegalPage>
  )
}
