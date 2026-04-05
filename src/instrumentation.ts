/**
 * Next.js instrumentation hook — runs once when the server starts.
 * Used to initialise the cron scheduler for trigger-based agent workflows.
 * @see https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { initScheduler } = await import('@/lib/scheduler')
    initScheduler()
  }
}
