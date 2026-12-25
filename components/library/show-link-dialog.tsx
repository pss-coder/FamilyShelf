'use client'

import { Check, Copy, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type ShowLinkDialogProps = {
  /** `/join#<token>`, or null when closed. */
  path: string | null
  memberName: string
  onClose: () => void
}

/**
 * Shows a member's link exactly once. The database stores only a hash, so
 * after this dialog closes nobody can see the link again; the owner would
 * have to reset it.
 */
export function ShowLinkDialog({ path, memberName, onClose }: ShowLinkDialogProps) {
  const [copied, setCopied] = useState(false)
  const url = path ? `${window.location.origin}${path}` : ''

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success('Link copied')
    } catch {
      toast.error("Couldn't copy automatically. Select the link and copy it.")
    }
  }

  return (
    <AlertDialog
      open={path !== null}
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false)
          onClose()
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-primary/10 text-primary">
            <KeyRound />
          </AlertDialogMedia>
          <AlertDialogTitle>Link for {memberName}</AlertDialogTitle>
          <AlertDialogDescription>
            Send this privately to {memberName}. It&apos;s their key to the library, so they should
            keep it. <strong>It won&apos;t be shown again.</strong> If it gets lost, reset it to make a
            new one.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex gap-2">
          <Input
            readOnly
            value={url}
            aria-label={`Link for ${memberName}`}
            onFocus={(e) => e.currentTarget.select()}
            className="h-9 font-mono text-xs"
          />
          <Button variant="outline" size="lg" onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <AlertDialogFooter>
          <AlertDialogAction
            onClick={() => {
              setCopied(false)
              onClose()
            }}
          >
            Done
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
