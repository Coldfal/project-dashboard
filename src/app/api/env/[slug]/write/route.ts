import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { ENV_DIR } from '@/lib/constants'
import { decryptValue, readSecretsFile } from '@/lib/secrets'
import { getAppKey, readSettings } from '@/lib/settings'

export async function POST(
  _req: NextRequest,
  { params }: { params: { slug: string } }
) {
  try {
    const envFilePath = path.join(ENV_DIR, `${params.slug}.json`)
    if (!fs.existsSync(envFilePath)) {
      return NextResponse.json({ error: 'No env vars configured for this project' }, { status: 404 })
    }

    const file = JSON.parse(fs.readFileSync(envFilePath, 'utf-8'))
    const appKey = getAppKey()
    const secretsFile = readSecretsFile()
    const settings = readSettings()
    const projectPath = path.join(settings.projectsRoot, params.slug)

    if (!fs.existsSync(projectPath)) {
      return NextResponse.json({ error: 'Project directory not found' }, { status: 404 })
    }

    const lines: string[] = []
    for (const v of file.vars) {
      let value = ''
      // Resolve via secretRef if available
      if (v.secretRef) {
        const secret = secretsFile.secrets.find((s: { id: string }) => s.id === v.secretRef)
        if (secret) {
          try {
            value = decryptValue(secret.encryptedValue, secret.iv, appKey)
          } catch {
            value = ''
          }
        }
      } else if (v.encryptedValue && v.iv) {
        try {
          value = decryptValue(v.encryptedValue, v.iv, appKey)
        } catch {
          value = ''
        }
      }
      if (v.description) lines.push(`# ${v.description}`)
      lines.push(`${v.key}=${value}`)
    }

    const dotEnvPath = path.join(projectPath, '.env')
    fs.writeFileSync(dotEnvPath, lines.join('\n') + '\n', 'utf-8')

    // Update lastWritten timestamp
    file.lastWritten = new Date().toISOString()
    fs.writeFileSync(envFilePath, JSON.stringify(file, null, 2))

    return NextResponse.json({ success: true, path: dotEnvPath, count: file.vars.length })
  } catch (err: unknown) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
