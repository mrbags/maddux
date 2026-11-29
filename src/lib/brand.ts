import type { Brand, BusinessProfile } from "./types";

/** The public branding from a profile, or null when there's nothing to show. */
export function brandPreview(profile: BusinessProfile | null): Brand | null {
  if (!profile || (!profile.businessName.trim() && !profile.logo)) return null;
  const { businessName, tagline, email, website, logo } = profile;
  return { businessName: businessName.trim(), tagline: tagline.trim(), email: email.trim(), website: website.trim(), logo };
}
