"use client";

// Closes the account for good, after the password is typed again.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TextField } from "@/components/field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export function DeleteAccount() {
  const router = useRouter();
  const queries = useQueryClient();
  const [password, setPassword] = useState("");
  const remove = useMutation({
    mutationFn: () => api("/auth/delete-account", "POST", { password }),
    onSuccess: () => {
      queries.clear();
      router.replace("/login");
    },
  });

  return (
    <AlertDialog
      onOpenChange={() => {
        setPassword("");
        remove.reset();
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="justify-self-start text-destructive">
          Delete account
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription>
            Your watches, alert history and devices are removed. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            remove.mutate();
          }}
        >
          <TextField
            id="delete-password"
            label="Your password"
            type="password"
            autoComplete="current-password"
            value={password}
            error={remove.error?.message}
            onChange={(event) => setPassword(event.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Keep</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={!password || remove.isPending}>
              Delete for good
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
