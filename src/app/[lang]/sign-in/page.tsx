import type { Metadata } from "next";
import { Fragment, Suspense } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { Seal } from "@/components/brand/seal";
import { LocaleSwitch } from "@/components/layout/navigation";
import { SkeletonText } from "@/components/ui/skeleton";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { WidgetsSignedOut } from "@/features/widgets/components/widget-keeper";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.signInTitle };
}

const INDENT = "clamp(1.5rem, 9vw, 10rem)";

/**
 * The cover you see before entering. The concept is set as on the Home cover;
 * the form sits on the right like a reply card. No sign-up: the space is
 * private to its two existing accounts.
 *
 * The page itself is static. Only the form reads the URL (`next`, `reason`),
 * so it renders inside <Suspense>.
 */
export default async function SignInPage() {
  const { t } = await getI18n();

  return (
    <div className="mx-auto flex min-h-dvh max-w-wide flex-col px-gutter pt-[env(safe-area-inset-top)]">
      <WidgetsSignedOut />
      <header className="flex h-nav items-center justify-between lg:h-masthead">
        <Wordmark />
        <LocaleSwitch />
      </header>

      <main
        id="main"
        tabIndex={-1}
        className="grid-editorial flex-1 content-center gap-y-12 py-10 outline-none lg:py-16"
      >
        <div className="col-span-full flex flex-col gap-6 lg:col-span-7 lg:gap-8">
          <p className="type-masthead text-ink">
            {t.meta.conceptLines.map((line, i) => (
              <Fragment key={line}>
                {i > 0 ? " " : null}
                <span
                  className="block"
                  style={i > 0 ? { paddingInlineStart: `calc(${i} * ${INDENT})` } : undefined}
                >
                  {line}
                </span>
              </Fragment>
            ))}
          </p>
          <p
            className="type-standfirst text-ink-soft"
            style={{ paddingInlineStart: `calc(${t.meta.conceptLines.length - 1} * ${INDENT})` }}
          >
            {t.meta.tagline}
          </p>
        </div>

        <section
          aria-labelledby="sign-in-title"
          className="col-span-full flex max-w-measure flex-col gap-8 lg:col-span-4 lg:col-start-9 lg:self-end"
        >
          <div className="flex flex-col gap-4">
            <Seal size={52} />
            <h1 id="sign-in-title" className="type-title text-ink">
              {t.auth.signInTitle}
            </h1>
            <p className="text-ink-soft">{t.auth.signInIntro}</p>
          </div>

          <Suspense fallback={<SkeletonText lines={4} />}>
            <SignInForm />
          </Suspense>

          <p className="border-t border-line pt-5 text-caption text-ink-soft">{t.auth.privateNote}</p>
        </section>
      </main>
    </div>
  );
}
