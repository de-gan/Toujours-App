# TOUJOURS — OUR LITTLE WORLD
## Master Product & Development Specification

You are the lead full-stack engineer, game systems designer, UI/UX designer, and technical architect responsible for implementing **Our Little World**, a new interactive feature within the existing Toujours relationship application.

Your responsibility is to integrate this feature into the existing production application, not create a separate application or prototype.

The result should be a polished, persistent, shared, interactive miniature world that two partners can gradually grow, customize, explore, and enjoy together.

This document is the authoritative product specification for this feature. Follow it throughout investigation, planning, implementation, and testing.

---

# PART 1 — PRODUCT VISION

## 1.1 Core concept

Our Little World is a private, shared, asynchronous virtual world belonging to the two users of Toujours.

The experience revolves around three interconnected pillars:

1. **Grow:** Maintain and customize a beautiful shared garden.
2. **Remember:** Build and personalize a shared constellation containing stars earned through achievements and meaningful milestones.
3. **Discover:** Explore a small number of environments, collect items, complete challenges, and gradually unlock new content.

The world should feel like a small place that belongs to the two partners.

The experience should encourage users to return regularly without creating obligations, pressure, or punishment for inactivity.

## 1.2 Design philosophy

The feature should feel:

- Romantic, without being excessively sentimental.
- Cozy, whimsical, and slightly magical.
- Sophisticated rather than childish.
- Interactive and game-like, rather than dashboard-like.
- Personal and meaningful rather than generic.
- Lightweight and responsive, especially on mobile.
- Rewarding without relying on addictive engagement mechanics.

Avoid:
- Generic mobile farming-game aesthetics.
- Excessive gradients, borders, and decorative UI.
- Overly cartoonish characters or visual assets.
- Unnecessary animations and particles.
- Excessive currencies and complicated progression.
- Competitive leaderboards.
- Punishing mechanics, daily streak pressure, or deteriorating plants.
- An unnecessarily large world with too many locations.

## 1.3 Visual direction

The environment should use a **2D illustrated aesthetic with layered depth**.

Use:
- Illustrated backgrounds.
- Layered environmental elements.
- Individual interactive plant and decoration assets.
- Subtle foreground and background depth.
- Carefully composed environmental lighting.
- Small, purposeful animations.
- Contextual interaction panels.

The daytime environment should feel warm, natural, and inviting.

The nighttime environment should transition into a more magical atmosphere with:
- Deep navy and indigo skies.
- Soft moonlight.
- Fireflies.
- Glowing flowers.
- Subtle stars.
- Warm lantern lighting.

The constellation interface should have its own distinct celestial visual identity.

Use the following palette as initial design guidance, adapting it to the existing Toujours design system:

Garden:
- Garden green: #526D58
- Sage: #A9BE98
- Warm cream: #E6D8B8
- Earth: #B78D67

Celestial:
- Midnight: #202B50
- Twilight: #6566A5
- Starlight: #D8BB76
- Moonlight: #A6B7D9

Do not apply these colors mechanically. Maintain sufficient contrast, visual hierarchy, and consistency with the existing application.

---

# PART 2 — WORLD STRUCTURE

## 2.1 Three initial locations

Keep the world intentionally small.

### Location 1: The Meadow

The primary environment and starting location.

Contains:
- Main customizable garden.
- Multiple planting beds.
- Small cottage.
- Pond.
- Trees and surrounding vegetation.
- Decorative placement areas.
- Environmental interactions.

Most daily gameplay takes place here.

### Location 2: The Moonlit Grove

An unlockable enchanted forest.

Contains:
- Rare and magical plants.
- Glowing vegetation.
- Mushrooms.
- Fireflies.
- Special collectibles.
- Nighttime discoveries.
- Celestial-themed decorations.

### Location 3: The Celestial Sanctuary

An unlockable elevated environment.

Contains:
- Small observatory.
- Celestial decorations.
- Special discoveries.
- A prominent entrance to the constellation interface.

Do not create additional locations for the initial release.

The constellation is a separate interactive interface, not another world location.

## 2.2 Location progression

The Meadow should be available immediately.

The other locations should unlock through a combination of experience levels and specific achievements.

Keep the unlock conditions configurable rather than scattering hardcoded requirements throughout the application.

Locked locations should be visible in the world map, with their requirements clearly communicated.

---

# PART 3 — THE GARDEN

## 3.1 Main garden experience

The garden is the primary interactive environment.

It should be a large illustrated scene rather than a grid of conventional dashboard cards.

Users should be able to interact directly with:
- Plants.
- Planting beds.
- Trees.
- Pond.
- Cottage.
- Decorations.
- Discoverable objects.

Interactions should open small contextual panels, popovers, or focused modals.

Avoid navigating to separate pages for simple garden actions.

## 3.2 Planting beds

Create a structured garden layout with predefined planting areas.

Each planting area should:
- Have a defined position.
- Have a defined size and planting capacity.
- Support appropriate plant types.
- Display its current contents.
- Support planting and relocating plants.
- Support replacing plants where appropriate.

Implement a garden edit mode.

In edit mode, users can:
- Select an available decoration.
- Place it in an eligible location.
- Move or reposition existing decorations.
- Remove or store decorations.
- Preview changes before saving.

Use controlled placement positions or a placement grid. Do not implement unrestricted freeform positioning if it compromises the illustrated composition or mobile usability.

## 3.3 Plant collection

Create an extensible plant catalog.

The initial collection should contain approximately 12–15 varieties.

Mandatory flower types include:

**Roses**
- White roses.
- Blue roses.

**Lotuses**
- White lotus.
- Pink lotus.

**Tulips**
- Red tulips.
- Pink tulips.
- Yellow tulips.
- White tulips.
- Purple tulips.

Additional varieties:
- Lavender.
- Sunflowers.
- Hydrangeas.
- Daisies.
- Flowering shrubs.
- Small ornamental trees.

Plants should have configurable:
- Unique IDs.
- Names and localized descriptions.
- Categories.
- Rarity.
- Seed costs.
- Growth requirements.
- Growth stages.
- Visual asset references.
- Eligible planting locations.
- Unlock conditions.
- Associated rewards, if applicable.

Do not hardcode the catalog into individual UI components.

## 3.4 Plant growth

Plants should have persistent growth stages:

1. Seedling.
2. Growing.
3. Mature.
4. Special, where applicable.

Growth should be based on accumulated care points and elapsed time.

Watering should contribute to growth.

Growth calculations must be deterministic and server-authoritative.

Do not require background jobs or continuous polling to advance plants. Calculate current growth using persisted timestamps and progress values when the world is loaded or an action is performed.

Plants must never die, disappear, or lose accumulated progress because users miss days.

Fully grown plants remain permanently in the garden unless deliberately relocated or removed by a user.

Avoid automatic harvesting that destroys plants.

## 3.5 Garden interactions

Implement:

- Watering.
- Collecting dew.
- Planting seeds.
- Viewing plant information.
- Moving plants where appropriate.
- Collecting available rewards.
- Discovering hidden objects.
- Decorating the garden.

Each action should provide immediate, subtle visual feedback.

Examples:
- Watering produces a brief water animation.
- Planting triggers a small growth or planting animation.
- A mature plant receives a subtle bloom animation.
- Collecting dew produces a short collection effect.

## 3.6 Garden decorations

Implement an extensible decoration catalog.

Initial decoration categories:
- Benches.
- Swings.
- Lanterns.
- Fountains.
- Garden arches.
- Stepping stones.
- Birdhouses.
- Small statues.
- Decorative fencing.
- Pond decorations.
- Outdoor furniture.

Decorations should be primarily cosmetic.

Do not create complicated resource-production systems for individual decorations.

---

# PART 4 — THE CONSTELLATION

## 4.1 Core experience

The constellation is a separate, immersive interactive star map.

Users accumulate stars through achievements and milestones, then decide how to arrange, connect, and personalize them.

This must be a genuine interactive experience, not a static illustration.

## 4.2 Star acquisition

Stars should be earned through configurable achievements.

Examples:
- First flower planted.
- First flower reaches maturity.
- First weekly challenge completed.
- Moonlit Grove unlocked.
- Rare plant discovered.
- New world level reached.
- Seasonal collection completed.

Support:
- Ordinary stars.
- Special stars.

Special stars should have distinct appearances and may unlock unique visual effects or patterns.

Do not allow users to repeatedly claim the same achievement reward.

## 4.3 Constellation customization

Users should be able to:
- View all earned stars.
- Select stars from their available collection.
- Place stars on a shared canvas.
- Move and rearrange placed stars.
- Connect stars using lines.
- Disconnect stars.
- Create custom patterns.
- Name constellations.
- Add descriptions.
- Associate dates.
- Optionally attach images to special stars.

All constellation changes are shared between both partners.

The constellation interface must support:
- Touch interaction.
- Desktop mouse interaction.
- Zooming.
- Panning.
- Responsive rendering.
- Saving changes.
- Reopening previously created constellations.

Use an appropriate lightweight rendering approach, such as SVG or HTML elements, after inspecting the existing stack.

Avoid introducing a large visualization or game engine without a compelling technical justification.

## 4.4 Meaningful stars

Allow special stars to contain:
- Title.
- Description.
- Date.
- Achievement source.
- Optional image.
- Special visual style.

Examples include relationship milestones, meaningful dates, and significant shared accomplishments.

Some stars should be generated automatically by achievements, while users should be able to personalize their presentation.

The constellation must never become a linear achievement tree. Creative placement and personalization are essential.

---

# PART 5 — PROGRESSION AND ECONOMY

## 5.1 World experience

Implement a shared world-level progression system.

Experience is earned through:
- Daily activities.
- Garden interactions.
- Challenges.
- Achievements.
- Discoveries.

Levels unlock general content:
- Plant varieties.
- Additional planting beds.
- Decorations.
- Customization options.
- New areas.
- Collectible categories.

Progression requirements should be configurable.

Avoid arbitrary level inflation or excessive grinding.

## 5.2 Dewdrops

Dewdrops are the primary spendable currency.

Earned through:
- Daily activities.
- Discoveries.
- Challenges.
- Certain achievements.

Spent on:
- Seeds.
- Decorations.
- Cosmetic variations.
- Garden customization items.

The currency is shared between both partners.

All spending and rewards must be atomic and validated server-side.

Prevent duplicate claims, negative balances, and race conditions.

## 5.3 Collectibles

Implement a shared collection system for:
- Plants.
- Decorations.
- Rare discoveries.
- Special celestial objects.
- Achievement rewards.

Include a collection interface showing:
- Unlocked items.
- Locked items.
- Item descriptions.
- Rarity.
- Unlock requirements.

Do not reveal every secret item's exact unlock conditions if doing so would spoil discoveries. Use appropriate hints.

---

# PART 6 — DAILY AND WEEKLY GAMEPLAY

## 6.1 Daily activities

Implement four categories:

1. Watering: water eligible plants.
2. Garden care: tend plants or collect dew.
3. Discovery: find a hidden object or collectible.
4. Daily challenge: complete a small interactive activity.

Daily activities should be short and optional.

The user should be able to participate without needing the other partner to be online.

Daily rewards should be claimable only once per eligible world and activity period.

Use a consistent server-controlled timezone and day boundary shared by both users.

Do not independently calculate different daily resets based on each partner's local timezone.

## 6.2 Daily discoveries

Introduce occasional environmental surprises.

Examples:
- Butterfly resting on a flower.
- Bottle containing a small message.
- Rare seed near the pond.
- Glowing mushroom in the grove.
- Shooting star.
- Hidden garden collectible.

These should be relatively uncommon and feel like discoveries.

Avoid creating a large number of random events that require constant database queries.

## 6.3 Weekly cooperative challenges

Implement one shared challenge per week.

Example challenges:
- Grow three different flower varieties.
- Collect a specified amount of dew.
- Discover hidden objects.
- Complete a small puzzle.
- Plant a special flower.
- Discover a celestial object.

Challenges should have:
- Title.
- Description.
- Start and end timestamps.
- Configurable requirements.
- Shared progress.
- Reward configuration.
- Completion status.

Both partners can contribute asynchronously.

Some challenges may track individual contributions, but the rewards and overall progress should remain shared.

Do not require simultaneous participation.

## 6.4 Mini-game architecture

Create a reusable mini-game framework that allows additional challenges to be introduced without rewriting the core application.

Initial activities may include:
- Flower color matching.
- Hidden object discovery.
- Seed sorting.
- Small image puzzles.
- Star-connection puzzles.

Do not attempt to build every possible mini-game in the initial release.

Prioritize two or three polished activities and make the architecture extensible.

---

# PART 7 — ENVIRONMENT AND ANIMATION

## 7.1 Time of day

Implement a shared world environment with:
- Day.
- Evening.
- Night.

Use server-controlled world time so both partners see the same environment.

Time transitions should be smooth and subtle.

## 7.2 Weather

Support occasional cosmetic weather:
- Rain.
- Clear skies.
- Optional seasonal environmental variations.

Weather should initially be cosmetic and must not create negative gameplay consequences.

## 7.3 Animation

Use lightweight, event-driven animations.

Examples:
- Flowers gently swaying.
- Butterflies flying.
- Birds visiting.
- Moving clouds.
- Pond ripples.
- Fireflies.
- Glowing nighttime flowers.
- Twinkling stars.
- Reward animations.
- Plant growth transitions.

Requirements:
- Prefer CSS and SVG.
- Avoid continuously running expensive animations.
- Use reduced-motion preferences.
- Pause or simplify nonessential animations when the page is not visible.
- Avoid unnecessary React rerenders.
- Avoid introducing heavy dependencies.
- Optimize illustrations and asset sizes.
- Maintain smooth mobile performance.

Sound effects should be optional, disabled by default, and user-controllable.

---

# PART 8 — SOCIAL AND SHARED EXPERIENCE

The world belongs to both partners.

Implement:
- Shared inventory.
- Shared currency.
- Shared progression.
- Shared garden.
- Shared constellation.
- Shared achievements.
- Shared challenges.
- Shared decorations.

Track individual contributions where useful.

Provide a compact activity history showing:
- Who performed an action.
- What changed.
- When it happened.

Examples:
- A flower was planted.
- A plant was watered.
- A decoration was placed.
- A star was discovered.
- A challenge was completed.

Allow small asynchronous interactions:
- Leave a flower for the other person.
- Place a decoration as a surprise.
- Attach a message to a special star.
- Discover an item prepared by the other person.

These should be optional additions, not mandatory gameplay requirements.

Use existing relationship membership and authorization infrastructure.

Do not create a new user authentication system.

---

# PART 9 — INTERFACE AND NAVIGATION

## 9.1 Main page

Create a dedicated Our World page within Toujours.

The primary navigation should contain:

- Garden.
- Constellation.
- Explore.
- Collection.

The main garden should occupy most of the available screen.

Use compact indicators for:
- Dewdrops.
- World level.
- Experience progress.
- Available activities.
- New discoveries.

Do not turn the page into a generic dashboard.

## 9.2 Interaction patterns

Clicking or tapping an object should open a contextual interface.

Examples:
- Plant: information, watering, and available actions.
- Empty planting bed: select a seed.
- Decoration: inspect, move, or remove.
- Cottage: customization or interior interaction.
- Observatory: open constellation.
- Discovery: reveal the collectible.

Keep interaction panels visually consistent with Toujours.

## 9.3 Home widget

Integrate a compact Our World widget into the existing Home page.

It should show:
- Illustrated garden preview.
- Current level.
- Today's activity progress.
- New discovery notifications.
- Direct access to Our World.

Respect the existing individual Home customization system.

Do not change the existing Home layout or widget behavior unnecessarily.

## 9.4 Localization

Support English and French.

Reuse the existing translation infrastructure.

All user-facing text must be localized, including:
- Plant names.
- Item descriptions.
- Activities.
- Challenges.
- Achievements.
- Notifications.
- Error messages.
- Contextual interactions.

Do not hardcode English strings throughout components.

---

# PART 10 — TECHNICAL AND ARCHITECTURAL REQUIREMENTS

## 10.1 Existing application

Use the current Toujours architecture.

The established project stack includes:
- Next.js App Router.
- React.
- TypeScript strict.
- Supabase Auth.
- Supabase PostgreSQL.
- Supabase Storage.
- Supabase Realtime.
- Tailwind CSS.
- Existing deployment infrastructure.

However, inspect the actual current repository and project instructions before assuming these details remain unchanged.

## 10.2 Database

Investigate the current schema before designing new tables.

Reuse:
- Existing user identities.
- Existing relationship records.
- Existing authentication.
- Existing authorization patterns.
- Existing localization infrastructure.

Potential conceptual entities include:

- Worlds.
- World members.
- Plant catalog.
- Garden plots.
- Planted instances.
- Decoration catalog.
- Placed decorations.
- Shared inventory.
- Activities.
- Challenges.
- Achievements.
- Constellation stars.
- Constellation layouts.
- Discoveries.
- Activity history.

These are conceptual entities, not mandatory table names.

Design the schema based on the actual codebase.

## 10.3 Security

Security is essential.

- Enforce authorization server-side.
- Scope all world access to the correct relationship.
- Validate all game actions.
- Prevent users from modifying unrelated worlds.
- Prevent duplicate reward claims.
- Prevent currency manipulation.
- Prevent duplicate achievements.
- Protect uploaded images.
- Validate constellation positions and data.
- Use database constraints and transactions where appropriate.
- Implement appropriate Supabase Row Level Security policies.
- Never trust client-supplied reward values, balances, or growth calculations.

The two partners should have access to the same shared world, but unrelated authenticated users must not be able to access it.

## 10.4 Performance

Prioritize:
- Lightweight illustrations.
- SVG and CSS where practical.
- Lazy loading.
- Minimal client-side state.
- Selective Realtime subscriptions.
- Server-authoritative state.
- No unnecessary polling.
- No expensive background simulation.
- No unnecessary full-page rerenders.

Do not introduce a game engine unless a documented technical investigation establishes that it is necessary.

## 10.5 Data integrity

Important game actions should be atomic.

Examples:
- Spending currency and receiving an item.
- Claiming an achievement reward.
- Advancing challenge progress.
- Planting a seed.
- Earning a star.

Implement safeguards against concurrent actions from both partners.

The database should remain the source of truth.

---

# PART 11 — DEVELOPMENT EXPECTATIONS

## 11.1 Quality

The result must be production-quality.

Do not settle for:
- Placeholder functionality.
- Buttons that do nothing.
- Fake rewards.
- Hardcoded demo data in production components.
- Inconsistent styling.
- Nonpersistent game state.
- Client-only authorization.
- Incomplete mobile interactions.

Temporary placeholders may be used during development, but identify and replace them before declaring the relevant phase complete.

## 11.2 Existing functionality

Do not unnecessarily rewrite or damage existing Toujours features.

Before making changes:
- Inspect the current project structure.
- Read CLAUDE.md and other project instructions.
- Inspect existing components and design patterns.
- Inspect Supabase schema and migrations.
- Inspect authentication and authorization.
- Inspect Home widget architecture.
- Inspect language infrastructure.

Prefer reusable components and integration over duplication.

## 11.3 Documentation

Maintain documentation for:
- Database schema.
- Game mechanics.
- Reward configuration.
- Progression rules.
- Plant catalog.
- Challenge configuration.
- Important architectural decisions.

Keep the documentation concise and synchronized with the implementation.

## 11.4 Testing

Test:
- Both partners accessing the same world.
- Simultaneous actions.
- Currency transactions.
- Plant growth.
- Duplicate reward prevention.
- Achievement unlocks.
- Daily reset.
- Weekly challenge reset.
- Constellation persistence.
- Responsive layouts.
- Mobile interactions.
- English and French localization.
- Security and authorization.
- Existing application functionality.

Run relevant type checks, linting, automated tests, and production builds.

---

# PART 12 — IMPLEMENTATION PRINCIPLES

1. Investigate before implementing.
2. Plan before modifying the database.
3. Build incrementally.
4. Keep the architecture extensible but avoid overengineering.
5. Reuse existing application infrastructure.
6. Implement actual persistent functionality.
7. Test each phase before continuing.
8. Preserve existing functionality.
9. Keep the visual quality consistent across the feature.
10. Do not declare completion based on appearance alone.

The final result should feel like a natural, beautifully integrated part of Toujours.