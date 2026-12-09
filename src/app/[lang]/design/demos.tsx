"use client";

/** Interactive specimens for the style guide. Development only. */
import { useState } from "react";
import { toast } from "sonner";
import { PullQuote } from "@/components/editorial/prose";
import { Unveil } from "@/components/motion/unveil";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";

export function ToastDemo() {
  const { t } = useI18n();
  return (
    <Button variant="secondary" onClick={() => toast(t.design.toastMessage)}>
      {t.design.toastShow}
    </Button>
  );
}

export function DialogDemo() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="danger">{t.design.dialogOpen}</Button>
      </DialogTrigger>
      <DialogContent title={t.design.dialogTitle} description={t.design.dialogBody}>
        <DialogActions>
          <DialogClose asChild>
            <Button variant="quiet">{t.design.dialogCancel}</Button>
          </DialogClose>
          <Button variant="primary" onClick={() => setOpen(false)}>
            {t.design.dialogConfirm}
          </Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

export function UnveilDemo() {
  const { t } = useI18n();
  const [round, setRound] = useState(0);
  return (
    <div className="flex flex-col items-start gap-6">
      <Unveil
        key={round}
        title={t.design.surpriseTitle}
        sealedLabel={t.seal.sealed}
        openLabel={t.seal.open}
      >
        <div className="flex flex-col gap-6">
          <PullQuote>{t.design.specimenQuote}</PullQuote>
          <p className="text-ink-soft">{t.design.surpriseBody}</p>
        </div>
      </Unveil>
      <Button variant="quiet" size="sm" onClick={() => setRound((r) => r + 1)}>
        {t.design.replay}
      </Button>
    </div>
  );
}
