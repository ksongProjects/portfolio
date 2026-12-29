import type { Metadata } from 'next'
import { Contact, LegalPage, Part } from '@/features/puddle-kings/components/legal-page'

export const metadata: Metadata = {
  title: { absolute: 'Privacy policy | Puddle Kings' },
  description: 'What Puddle Kings keeps about its players, why, for how long, and how to delete it.',
}

// It has to say what the game really does. Compare it with mini-games-server (accounts.js, arcade-profiles.js, wave-records.js, support.js, stats.js) when that changes.
export default function PrivacyRoute() {
  return (
    <LegalPage
      page="privacy"
      short={
        <p>
          <strong>In short:</strong> we keep your progress and the name you choose in the game. We do not ask for your real name, and you only give us an email address if you want an answer from support. If you agree, we also keep play
          data, such as which levels are too hard, to make the game better. There are no ads, we do not follow you in other apps or on websites, and we never sell data. You can delete everything in the app.
        </p>
      }
    >
      <Part title="Who we are">
        <p>
          Puddle Kings (&ldquo;the game&rdquo;) is made by ksongProjects (&ldquo;we&rdquo;, &ldquo;us&rdquo;), and we are responsible for the data below. You can write to us with &ldquo;Contact support&rdquo; in
          the settings of the game, or at <Contact />.
        </p>
      </Part>

      <Part title="What we keep, and why">
        <ul>
          <li>
            <strong>A player number.</strong> Your phone makes a random key the first time you play. Our server keeps only a fingerprint of it, so that your progress stays yours.
          </li>
          <li>
            <strong>Your progress.</strong> Experience, gold, crystals, gear, hats, traits, stars, your units and the job they are on, gifts you got, and your results in the weekly challenge, the jobs of
            the army and other modes, with dates.
          </li>
          <li>
            <strong>The name you choose in the game.</strong> Other players see it in a room, in a match and on the lists. Please do not use your real name.
          </li>
          <li>
            <strong>Signing in, if you want to.</strong> Google or Apple tells us an id that stands for you. We keep a fingerprint of that id and which of the two it was. We do not ask them for
            your name or email address, and we never see your password.
          </li>
          <li>
            <strong>What you write to support.</strong> &ldquo;Contact support&rdquo; sends us your message, the version of the game, the system of your phone and its version, and your email
            address if you enter one. It reaches us as an email. We use it to answer you and to make the game better.
          </li>
        </ul>
        <p>We need this to run the game you asked for. Without it there would be no progress, no lists and no second phone.</p>
      </Part>

      <Part id="play-data" title="Play data, only if you agree">
        <p>
          When you start the app for the first time, it asks if we may keep play data. We use it to see what players like, what is too hard and where the game is slow or breaks, and for nothing else. If
          you say no, we keep none of it, and you can play everything all the same. Apps older than this question send no play data. It is:
        </p>
        <ul>
          <li>
            <strong>Your matches.</strong> The mode and the level, if you won or left, how long it took, your weapon, upgrades, traits and hat, your shots, dashes, emojis and breaks as numbers, what you
            earned and picked, how long you waited for others, and where on the map and by whom you were knocked out.
          </li>
          <li>
            <strong>The shop and your gear.</strong> What you buy, take or learn, and what you wanted but could not afford.
          </li>
          <li>
            <strong>How you use the app.</strong> When you open it, which screens you see and for how long, clips you watch or skip, some of the buttons you tap, and changes of settings. Not what you
            type, and not the name you choose.
          </li>
          <li>
            <strong>How it runs.</strong> Pictures per second, how fast the server answers, lost connections and errors, with the version of the game, the model and system of your phone, the size of its
            screen, your language and your time zone.
          </li>
        </ul>
        <p>
          It is kept under your player number, without your name, email address, IP address, location or an advertising id. We do not combine it with data from others. You can change your mind at any
          time: turn off &ldquo;Share play data&rdquo; in the settings, and we stop and delete what we have of it.
        </p>
      </Part>

      <Part title="What we use for a moment only">
        <ul>
          <li>
            <strong>Emojis.</strong> The emoji you pick in a match is shown to the others in it, and is not kept. There is no text or voice chat.
          </li>
          <li>
            <strong>Your IP address.</strong> The server needs it to answer you, and counts connections and requests from it to keep the game safe from misuse. We do not store it with your
            progress. The companies that host the game may keep it in their own technical logs for a while.
          </li>
        </ul>
      </Part>

      <Part title="What stays on your phone">
        <p>
          Your settings and the random key. On an iPhone the key can outlast the app, so your progress may come back when you install the game again. The game does not use your location, contacts,
          camera or microphone.
        </p>
      </Part>

      <Part title="Who else is involved">
        <ul>
          <li>Companies that host the game server, its database and this website for us. They handle the data only on our behalf. Their computers may stand in another country than yours.</li>
          <li>Resend, which delivers your message to support to us, and the company that keeps our mailbox.</li>
          <li>Google or Apple, if you sign in with them, and the store you got the game from. Their own privacy policies apply to what they do.</li>
        </ul>
        <p>We do not sell data or share it for advertising. We would only hand it to authorities if the law makes us.</p>
      </Part>

      <Part title="The demo and this website">
        <p>
          The demo in the browser keeps your settings in that browser and no progress. This website counts visits and measures how fast its pages load with Vercel Analytics and Speed Insights, which
          use no cookies.
        </p>
      </Part>

      <Part title="For how long">
        <p>We keep your progress until you delete it, so that it is still there after a long break. We keep messages to support for as long as we need them to help you and to improve the game. Play data is deleted after 90 days. After that only sums stay, such as how many matches there were on a day, which say nothing about single players.</p>
      </Part>

      <Part id="delete" title="How to delete your data">
        <ol style={{ paddingLeft: '1.3em', margin: '0 0 10px', listStyle: 'decimal' }}>
          <li>Open Puddle Kings and tap your level at the top of the main page.</li>
          <li>Under &ldquo;Account&rdquo;, tap &ldquo;Delete my data&rdquo; and confirm.</li>
        </ol>
        <p>
          That deletes your progress, your results, your place on the lists, your play data and the link to Google or Apple, at once and on every phone. It cannot be undone. Backups of the database may hold a copy
          until they are replaced. Messages you sent to support are not part of it: write to us, and we delete those too. If you no longer have the app, write to us at <Contact />. As a guest you are only known by the key on your phone, so without it we may not be able to tell which
          progress is yours.
        </p>
      </Part>

      <Part title="Your rights">
        <p>
          Depending on where you live, you may ask what we have about you, get a copy of it, have it corrected or deleted, object to how we use it, or take back what you agreed to. Write to us and we will answer. You may also
          complain to the data protection authority where you live.
        </p>
      </Part>

      <Part title="Children">
        <p>
          Puddle Kings is for players aged 13 and over, because they play online with others and we keep their progress under a player number. We do not knowingly keep data of younger children. If you think a child under 13 plays, write to us and we will
          delete the data.
        </p>
      </Part>

      <Part title="Changes">
        <p>If the game starts to handle data in another way, we change this page and the date at the top.</p>
      </Part>
    </LegalPage>
  )
}
