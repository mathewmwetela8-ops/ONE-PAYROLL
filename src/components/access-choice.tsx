/** How a new person gets in: a temporary password you send them yourself, or an emailed link. */
export function AccessChoice({ smsReady }: { smsReady?: boolean }) {
  return (
    <fieldset className="space-y-2 rounded-2xl bg-white/60 p-3 ring-1 ring-line sm:col-span-2">
      <legend className="px-1 text-sm font-bold">How do they get in?</legend>
      <label className="flex items-start gap-2 text-sm">
        <input type="radio" name="access" value="temp" defaultChecked className="mt-1 h-4 w-4 accent-brand" />
        <span>
          <b>Link and temporary password</b>
          <span className="block text-xs text-muted">You get a ready message to send on WhatsApp or SMS. They change the password when they first log in.</span>
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="radio" name="access" value="link" className="mt-1 h-4 w-4 accent-brand" />
        <span>
          <b>Email them a link to choose a password</b>
          <span className="block text-xs text-muted">Needs email set up on the server. The link works once, for 3 days.</span>
        </span>
      </label>
      <label className="ml-6 flex items-center gap-2 text-xs font-semibold">
        <input type="checkbox" name="sms" defaultChecked={smsReady} className="h-4 w-4 accent-brand" />
        With the emailed link, also send it by SMS
      </label>
    </fieldset>
  );
}
