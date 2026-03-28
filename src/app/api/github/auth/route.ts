import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import { GITHUB_FILE, APP_DATA_DIR } from '@/lib/constants'
import { readSettings } from '@/lib/settings'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const action = body.action || 'initiate'

    const settings = readSettings()
    const clientId = settings.githubClientId

    if (!clientId) {
      return NextResponse.json(
        { error: 'no_client_id', error_description: 'GitHub OAuth App Client ID not configured. Add it in the GitHub section of the sidebar.' },
        { status: 400 }
      )
    }

    if (action === 'initiate') {
      const res = await fetch('https://github.com/login/device/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ client_id: clientId, scope: 'repo user read:org' }),
      })
      const data = await res.json()
      return NextResponse.json(data)
    }

    if (action === 'poll') {
      const { device_code } = body
      const res = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          device_code,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        }),
      })
      const data = await res.json()

      if (data.access_token) {
        const userRes = await fetch('https://api.github.com/user', {
          headers: {
            Authorization: `token ${data.access_token}`,
            Accept: 'application/vnd.github.v3+json',
          },
        })
        const user = await userRes.json()
        const github = {
          token: data.access_token,
          login: user.login,
          name: user.name,
          avatar_url: user.avatar_url,
          public_repos: user.public_repos,
          total_private_repos: user.total_private_repos || 0,
          connectedAt: new Date().toISOString(),
        }
        fs.mkdirSync(APP_DATA_DIR, { recursive: true })
        fs.writeFileSync(GITHUB_FILE, JSON.stringify(github, null, 2))
        return NextResponse.json({ success: true, ...github })
      }
      return NextResponse.json(data)
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE() {
  try {
    if (fs.existsSync(GITHUB_FILE)) fs.unlinkSync(GITHUB_FILE)
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
