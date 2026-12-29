import type { Metadata } from 'next'
import Link from 'next/link'
import { Contact, LegalPage, Part } from '@/features/puddle-kings/components/legal-page'

export const metadata: Metadata = {
  title: { absolute: 'Terms of use | Puddle Kings' },
  description: 'The rules for playing Puddle Kings, the age it is made for, and what you can expect from us.',
}

export default function TermsRoute() {
  return (
    <LegalPage
      page="terms"
      short={
        <p>
          <strong>In short:</strong> Puddle Kings is for ages 13 and over. Play fair, be kind, and have fun. The game is still being made, so things may change.
        </p>
      }
    >
      <Part title="1. These terms">
        <p>
          They are an agreement between you and ksongProjects (&ldquo;we&rdquo;, &ldquo;us&rdquo;) about the game Puddle Kings: the app, its demo in the browser and the server behind them (&ldquo;the
          game&rdquo;). The app asks you to agree to them before you play for the first time. By playing you accept them. If you do not accept them, please do not play.
        </p>
      </Part>

      <Part id="age" title="2. Age">
        <p>
          <strong>The game is for players aged 13 and over.</strong> If you are not yet an adult where you live, ask a parent or guardian to read these terms with you and to agree.
        </p>
        <ul>
          <li>Mild cartoon violence: small figures knock each other out with water bombs. No blood, no realistic weapons.</li>
          <li>Online games with other players. There is no text or voice chat, only a few emojis. We do not check the names players choose.</li>
          <li>No ads, no gambling, and nothing to buy with real money.</li>
        </ul>
        <p>This is our own recommendation. An app store may show a rating of its own for your country.</p>
      </Part>

      <Part title="3. What you may do">
        <p>
          We give you a personal, non-exclusive, non-transferable licence to play the game for your own enjoyment. It is licensed to you, not sold. You may make and show videos, streams, pictures and
          reviews of it, and earn money with them.
        </p>
      </Part>

      <Part title="4. What you may not do">
        <ul>
          <li>use a name that insults, threatens or harasses others, or that stands for hate, sexual content, spam or anything against the law</li>
          <li>use a name that gives away private information about yourself or others</li>
          <li>cheat, use bots or changed versions of the game, or use mistakes in it to harm others</li>
          <li>attack or overload the server, or try to get at the data of other players</li>
          <li>sell or pass on the game, or take pictures, sounds or code out of it to use them elsewhere</li>
        </ul>
        <p>The law where you live may give you rights in spite of this list. To report somebody, write to us at <Contact />.</p>
      </Part>

      <Part title="5. Your progress and account">
        <p>
          You can play as a guest, or connect Google or Apple to keep your progress on another phone. Gold, gear and everything else in the game have no value in real money. They cannot be sold or
          exchanged outside the game. What we keep about you is in the <Link href="/puddle-kings/privacy">privacy policy</Link>, together with{' '}
          <Link href="/puddle-kings/privacy#delete">how to delete it</Link>.
        </p>
      </Part>

      <Part title="6. The game may change">
        <p>
          The game is not finished. It may contain mistakes, the server may be away for a time, and updates may change or remove things. Progress may be lost. We do not promise that there will be
          updates, support or a finished version, and we may end the game.
        </p>
      </Part>

      <Part title="7. If you break the rules">
        <p>We may remove names or results, or keep you out of the game, if you seriously or repeatedly break these terms.</p>
      </Part>

      <Part title="8. Who owns what">
        <p>The game belongs to ksongProjects and to those who licensed parts of it to us. Fonts, music and code by others stand under their own licences.</p>
      </Part>

      <Part title="9. Warranty and liability">
        <p>
          As far as the law allows, the game comes &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranty of any kind, and we are not liable for indirect or consequential damages, or for
          lost data, that come from the game or from not being able to use it.
        </p>
        <p>Nothing in these terms excludes liability that the law does not let us exclude, or takes away rights that you have as a consumer where you live.</p>
      </Part>

      <Part title="10. App stores">
        <p>
          If you got the game from the App Store or Google Play, these terms are between you and us, not with Apple or Google. They owe you no support for the game and are not responsible for it.
          The rules of the store apply too. Apple and its subsidiaries may rely on these terms and enforce them against you.
        </p>
      </Part>

      <Part title="11. The rest">
        <p>
          You may stop at any time by deleting your data and removing the game. If a part of these terms is not valid, the others stay valid. When we change them, we change the date at the top. Questions?
          Write to us at <Contact />.
        </p>
      </Part>
    </LegalPage>
  )
}
