// Database Webhook target: fires on INSERT into public.comments.
// Pushes the comment to the post's author and anyone else who has commented
// on it — everyone in the conversation except the commenter.
import { admin, sendToUsers, type PushPayload } from '../_shared/webpush.ts'

interface WebhookBody {
  type: string
  table: string
  record: {
    id: string
    entry_id: string
    user_id: string
    body: string
  }
}

Deno.serve(async (req) => {
  try {
    const body = (await req.json()) as WebhookBody

    if (body.type !== 'INSERT' || body.table !== 'comments') {
      return new Response('ignored', { status: 200 })
    }

    const { entry_id: entryId, user_id: commenterId } = body.record

    const [{ data: entry }, { data: thread }, { data: commenter }] =
      await Promise.all([
        admin.from('entries').select('user_id').eq('id', entryId).maybeSingle(),
        admin.from('comments').select('user_id').eq('entry_id', entryId),
        admin
          .from('profiles')
          .select('display_name')
          .eq('id', commenterId)
          .maybeSingle(),
      ])

    if (!entry) return new Response('entry gone', { status: 200 })

    const recipients = new Set<string>([entry.user_id as string])
    for (const c of thread ?? []) recipients.add(c.user_id as string)
    recipients.delete(commenterId)

    const name = commenter?.display_name ?? 'Your friend'
    const onYours = entry.user_id !== commenterId
    const payload: PushPayload = {
      title: onYours
        ? `💬 ${name} commented on your meal`
        : `💬 ${name} replied`,
      body: body.record.body,
      url: `/entry/${entryId}`,
    }

    const result = await sendToUsers([...recipients], payload)
    return Response.json({ ok: true, ...result })
  } catch (err) {
    console.error(err)
    return Response.json({ ok: false, error: String(err) }, { status: 500 })
  }
})
