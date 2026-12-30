'use client'

import { type FormEvent, startTransition, useActionState } from 'react'
import { type DeleteRequestState, requestDeletion } from '../delete-request'
import styles from './delete-form.module.css'

const SAYS: Record<DeleteRequestState['status'], string> = {
  idle: '',
  sent: 'Your request has been sent. We will reply to your email address.',
  name: 'Please enter the display name you use in the game.',
  mail: 'Please enter a valid email address, so that we can reply to you.',
  often: 'We have received several requests in a short time. Please try again in ten minutes.',
  failed: 'Your request could not be sent. Please try again later.',
}

export function DeleteForm() {
  const [{ status }, send, sending] = useActionState<DeleteRequestState, FormData>(requestDeletion, { status: 'idle' })

  /** React empties a form after its action. This way what people wrote stays when something is wrong with it. */
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    startTransition(() => send(data))
  }

  if (status === 'sent') return <p role="status">{SAYS.sent}</p>

  return (
    <form action={send} onSubmit={submit} className={styles.form}>
      <label>
        Display name in the game
        <input name="name" required maxLength={40} autoComplete="off" />
      </label>
      <label>
        How you signed in
        <select name="account" defaultValue="google">
          <option value="google">Google</option>
          <option value="apple">Apple</option>
          <option value="guest">I played as a guest</option>
        </select>
      </label>
      <label>
        Your email address
        <input name="mail" type="email" required maxLength={254} autoComplete="email" />
      </label>
      <label>
        Anything that helps us find your progress, such as your level (optional)
        <textarea name="more" rows={3} maxLength={500} />
      </label>
      <button disabled={sending}>{sending ? 'Sending…' : 'Request deletion'}</button>
      <p role="status">{SAYS[status]}</p>
    </form>
  )
}
