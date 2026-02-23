"use client";

import { AuthUIContext } from "@daveyplate/better-auth-ui";
import { useForm, useStore } from "@tanstack/react-form";
import { Loader2 } from "lucide-react";
import { useContext } from "react";
import z from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function nameToSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function CreateOrganizationDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const {
    authClient,
    localization,
    organization: organizationOptions,
    navigate,
    toast,
    onSessionChange,
  } = useContext(AuthUIContext);

  const form = useForm({
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      const slug = nameToSlug(value.name);

      const createResult = await authClient.organization.create({
        name: value.name,
        slug,
      });

      if (createResult.error) {
        toast({
          variant: "error",
          message:
            createResult.error.message ?? "Failed to create organization",
        });
        return;
      }

      if (organizationOptions?.pathMode === "slug") {
        navigate(`${organizationOptions.basePath}/${createResult.data.slug}`);
        return;
      }

      const setActiveResult = await authClient.organization.setActive({
        organizationId: createResult.data.id,
      });

      if (setActiveResult.error) {
        toast({
          variant: "error",
          message:
            setActiveResult.error.message ??
            "Failed to set organization active",
        });
        return;
      }

      onSessionChange?.();

      onOpenChange(false);
      form.reset();

      toast({
        variant: "success",
        message: localization.CREATE_ORGANIZATION_SUCCESS,
      });
    },
    validators: {
      onSubmit: z.object({
        name: z
          .string()
          .min(
            1,
            `${localization.ORGANIZATION_NAME} ${localization.IS_REQUIRED}`
          ),
      }),
    },
  });

  const isSubmitting = useStore(form.store, (s) => s.isSubmitting);

  return (
    <Dialog
      onOpenChange={(value) => {
        if (!value) {
          form.reset();
        }
        onOpenChange(value);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-lg md:text-xl">
            {localization.CREATE_ORGANIZATION}
          </DialogTitle>
          <DialogDescription className="text-xs md:text-sm">
            {localization.ORGANIZATIONS_INSTRUCTIONS}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            form.handleSubmit();
          }}
        >
          <form.Field name="name">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>
                  {localization.ORGANIZATION_NAME}
                </Label>
                <Input
                  id={field.name}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  placeholder={localization.ORGANIZATION_NAME_PLACEHOLDER}
                  value={field.state.value}
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-destructive text-sm">
                    {field.state.meta.errors[0]?.message}
                  </p>
                )}
              </div>
            )}
          </form.Field>

          <DialogFooter>
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              {localization.CANCEL}
            </Button>

            <Button disabled={isSubmitting} type="submit">
              {isSubmitting && <Loader2 className="animate-spin" />}
              {localization.CREATE_ORGANIZATION}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
