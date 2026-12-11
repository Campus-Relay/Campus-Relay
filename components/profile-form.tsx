import { saveProfile } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import type { Profile, University } from "@/lib/data";

export type Preferences = { mode: string; interests: string[]; available: boolean; match_notifications: boolean; language: string | null; deletion_requested_at: string | null };

export function ProfileForm({ profile, preferences, expertise, universities, topics, settings, guide, next }: {
  profile: Profile | null; preferences: Preferences | null; expertise: string[]; universities: University[];
  topics: { slug: string; name: string }[]; settings?: boolean; guide?: boolean; next?: string;
}) {
  return <ActionForm action={saveProfile} submit={settings ? "Save changes" : "Finish setup"}>
    <input type="hidden" name="from" value={settings ? "settings" : "onboarding"} /><input type="hidden" name="next" value={next ?? ""} />
    <div className="form-grid">
      <label className="field">Display name<input name="name" required defaultValue={profile?.display_name} minLength={2} maxLength={60} autoComplete="nickname" /></label>
      <label className="field">Username<input name="username" required defaultValue={profile?.username} minLength={3} maxLength={24} pattern="[a-z0-9_]{3,24}" autoComplete="username" autoCapitalize="none" /><small>3–24 lowercase letters, numbers or underscores.</small></label>
    </div>
    <label className="field">Public bio (optional)<textarea name="bio" defaultValue={profile?.bio} maxLength={400} rows={3} /></label>
    <div className="form-grid">
      <label className="field">How you’ll use CampusRelay<select name="mode" defaultValue={preferences?.mode ?? (guide ? "guide" : "explorer")}><option value="explorer">Explorer</option><option value="guide">Guide</option><option value="both">Both</option></select></label>
      <label className="field">Current or prospective university<select name="university" defaultValue={profile?.university_id ?? ""}><option value="">Undecided / Other</option>{universities.filter(({ id }) => id).map((entry) => <option key={entry.slug} value={entry.id!}>{entry.name}</option>)}</select></label>
    </div>
    <fieldset><legend>Topics you’re interested in</legend><div className="checkbox-grid">{topics.map((topic) => <label className="checkbox" key={topic.slug}><input type="checkbox" name="interests" value={topic.slug} defaultChecked={preferences?.interests.includes(topic.slug)} />{topic.name}</label>)}</div></fieldset>
    <fieldset><legend>Topics you can help with</legend><div className="checkbox-grid">{topics.map((topic) => <label className="checkbox" key={topic.slug}><input type="checkbox" name="expertise" value={topic.slug} defaultChecked={expertise.includes(topic.slug)} />{topic.name}</label>)}</div></fieldset>
    <label className="field">Language you can answer in (optional)<input name="language" maxLength={20} defaultValue={preferences?.language ?? ""} placeholder="English" /></label>
    <label className="checkbox"><input type="checkbox" name="available" defaultChecked={preferences?.available ?? true} />I’m available to answer matched questions</label>
    <label className="checkbox"><input type="checkbox" name="notify" defaultChecked={preferences?.match_notifications ?? true} />Send in-app notifications when I match a question</label>
  </ActionForm>;
}
