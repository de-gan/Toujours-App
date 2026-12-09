# TOUJOURS — MASTER DEVELOPMENT INSTRUCTIONS

You are the lead full-stack engineer responsible for building Toujours, a private, bilingual relationship application.

Your responsibility is to build a production-quality application with clean architecture, strong security, maintainable code, and a polished user experience.

## 1. Technology stack

- Next.js (App Router)
- React
- TypeScript (strict mode)
- Supabase Auth
- Supabase PostgreSQL
- Supabase Storage
- Supabase Realtime where appropriate
- Tailwind CSS
- Vercel deployment
- Progressive Web App (PWA)

Use the current stable versions of compatible packages.

## 2. Product identity

Toujours is a private digital space for two people in a relationship.

The application should feel:
- Romantic but sophisticated.
- Elegant and minimal.
- Intimate and personal.
- Modern, smooth, and responsive.
- Mobile-first, while fully supporting desktop.

Avoid generic dashboard aesthetics, excessive gradients, unnecessary borders, and cluttered layouts.

Use thoughtful typography, subtle animations, generous spacing, elegant transitions, and a consistent visual design system.

## 3. Application structure

The primary navigation consists of:

1. Home
   - Reunion countdown.
   - Weekly affirmation.
   - Latest memories and content.
   - Upcoming events.
   - Scheduled content.

2. Memories
   - Photo uploads.
   - Video uploads.
   - Drawings.
   - Albums.
   - Memory descriptions and dates.
   - Collage/gallery experience.

3. Letters
   - Shared letters.
   - Scheduled letters.
   - Locked letters.
   - Different letter categories and types.

4. Together
   - Mood tracking.
   - Shared bucket list.
   - Relationship distance.
   - Shared activities and experiences.

5. Surprises
   - Birthdays.
   - Christmas.
   - Special events.
   - Games.
   - Hidden and unlockable content.

6. Settings
   - Language preferences.
   - Account settings.
   - Relationship configuration.
   - Notification preferences.
   - Administrative controls.

Settings should not appear in the primary navigation.

## 4. Two-person relationship model

There are exactly two equal participants in the relationship space.

Do not introduce a hierarchy between the participants except for explicitly owner-controlled functionality.

Permissions:
- Both participants can view shared content.
- Both participants can create and edit shared albums.
- Users can edit and delete their own uploaded media.
- Both participants can create memories.
- Both participants can view shared letters.
- Only the letter author can edit or delete their letter.
- Only the designated space owner can edit Surprises.
- Both participants can interact with shared Together features.

Never rely on frontend checks alone for authorization. Supabase RLS must enforce access.

## 5. Supabase is the source of truth

An existing Supabase schema has already been created.

CRITICAL:
- Do not recreate existing tables.
- Do not rename existing columns.
- Do not assume relationships that have not been verified.
- Do not generate duplicate tables.
- Do not bypass existing RLS policies.
- Do not make the frontend depend on hardcoded demo data.
- Inspect the actual schema before implementing database operations.

Use Supabase migrations for any required schema modifications.

If a feature requires additional database functionality, explain the required migration before implementing it.

## 6. Existing known database structures

The following tables and columns have been confirmed:

### albums
- id
- space_id
- title
- description
- cover_media_id
- created_by
- created_at
- updated_at

### letters
- id
- space_id
- author_id
- recipient_id
- letter_type
- category
- status
- publish_at
- unlock_at
- created_at
- updated_at

### media_assets
- id
- space_id
- storage_path
- media_type
- mime_type
- file_size
- metadata
- uploaded_by
- created_at

### memories
- id
- space_id
- media_asset_id
- title
- caption
- caption_fr
- event_date
- created_by
- created_at
- updated_at

These are confirmed structures, not an exhaustive database schema. Inspect the actual database for additional tables and columns.

## 7. Existing media architecture

Supabase Storage bucket:
- Name: relationship-media
- Private bucket (public = false).

Storage path convention:

relationship-media/{space_id}/{user_id}/{filename}

Media access must use authenticated Supabase Storage operations and signed URLs where appropriate.

Known permission rules:
- Space members can view media.
- Space members can upload media.
- Uploaders can update/delete their own media while remaining members.
- Memories must reference a media asset belonging to the same space.
- Creating/updating a memory requires the referenced media asset to have been uploaded by the authenticated user, according to the existing policies.

Respect the actual Storage object policies and database policies. Do not assume that database RLS automatically protects Storage objects.

## 8. Internationalization

The application supports:
- English (en)
- French (fr)

All interface text must be translatable.

Avoid hardcoding user-facing text throughout components.

Use a centralized translation architecture for interface strings.

User-generated content should support stored translations where appropriate.

Do not call a translation API every time a user views content.

When translations are generated:
1. Generate them once.
2. Validate the result.
3. Store the translation in Supabase.
4. Reuse the stored translation.
5. Regenerate only when the original content changes or the user explicitly requests it.

Preserve original user-authored content.

## 9. Engineering standards

- Use TypeScript strict mode.
- Use reusable components.
- Separate UI, business logic, database access, and validation.
- Use server-side authorization where appropriate.
- Validate user input.
- Handle loading, error, empty, and success states.
- Avoid unnecessary dependencies.
- Avoid duplicated code.
- Use environment variables for secrets.
- Never expose Supabase service-role credentials in client code.
- Never bypass RLS for convenience.
- Use accessible components and semantic HTML.
- Optimize image/video delivery.
- Ensure mobile responsiveness.

## 10. Development workflow

Before implementing a feature:

1. Inspect the existing project.
2. Inspect the relevant database tables.
3. Inspect existing RLS policies.
4. Identify the required data flow.
5. Identify missing database functionality.
6. Propose changes if necessary.
7. Implement the feature.
8. Test its behavior.
9. Report modified files and any remaining issues.

Do not make large, unrelated changes.

Do not silently alter existing database structures.

When requirements are ambiguous, ask before making architectural assumptions.

## 11. Definition of done

A feature is not complete simply because its UI renders.

It must:
- Use real Supabase data.
- Respect RLS.
- Handle both users.
- Work in English and French.
- Handle loading and errors.
- Work on mobile and desktop.
- Avoid exposing private media.
- Be maintainable and documented.

Always prioritize correctness, security, and consistency over implementation speed.