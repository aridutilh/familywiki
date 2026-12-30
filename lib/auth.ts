import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { COOKIE, verifySession } from './session'

/**
 * Second lock. proxy.ts already turns away anyone without a session, but every
 * page calls this too, so a proxy bypass alone would not expose an article.
 */
export async function requireUser(): Promise<string> {
  const jar = await cookies()
  const user = verifySession(jar.get(COOKIE)?.value)
  if (!user) redirect('/login')
  return user
}
