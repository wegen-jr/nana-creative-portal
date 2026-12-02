"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  Loader2,
  Building2,
  User,
  Phone,
  Calendar,
  UploadCloud,
  X,
  FileText,
  CheckCircle2,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import { Company } from "@/types/api.types";
import companyService from "@/services/companyService";
import { useToast } from "@/contexts/ToastContext";
import { isImageUrl } from "@/utils/apiHelpers";

interface CompanyDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  companyToEdit: Company | null;
}

const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export default function CompanyDrawer({
  isOpen,
  onClose,
  onSuccess,
  companyToEdit,
}: CompanyDrawerProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form fields matching backend schema
  const [companyName, setCompanyName] = useState("");
  const [managerName, setManagerName] = useState("");
  const [managerPhone, setManagerPhone] = useState("");
  const [registrationDate, setRegistrationDate] = useState("");

  // File upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [existingDocUrl, setExistingDocUrl] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Submission & Validation state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const today = new Date().toISOString().split("T")[0];
      if (companyToEdit) {
        setCompanyName(companyToEdit.companyName || "");
        setManagerName(companyToEdit.managerName || "");
        setManagerPhone(companyToEdit.managerPhone || "");
        const parsedDate = companyToEdit.date
          ? new Date(companyToEdit.date)
          : null;
        setRegistrationDate(
          parsedDate && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toISOString().split("T")[0]
            : today
        );
        setExistingDocUrl(companyToEdit.documentUrl || null);
      } else {
        setCompanyName("");
        setManagerName("");
        setManagerPhone("");
        setRegistrationDate(today);
        setExistingDocUrl(null);
      }

      setSelectedFile(null);
      setPreviewUrl(null);
      setFieldErrors({});
    });

    return () => {
      cancelled = true;
    };
  }, [companyToEdit, isOpen]);

  // Clean up blob object URLs
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (file: File | null) => {
    if (!file) {
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      toast.error(
        "Invalid file format. Please upload PNG, JPG, WEBP, SVG, or PDF."
      );
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error("File exceeds safe 5MB limit. Please select a smaller file.");
      return;
    }

    setSelectedFile(file);
    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    } else {
      setPreviewUrl(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setExistingDocUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    const trimmedName = companyName.trim();
    const trimmedManager = managerName.trim();
    const trimmedPhone = managerPhone.trim();

    if (!trimmedName) {
      errors.companyName = "Registered company name is required.";
    } else if (trimmedName.length < 2) {
      errors.companyName = "Company name must be at least 2 characters.";
    }

    if (!trimmedManager) {
      errors.managerName = "Manager name is required.";
    } else if (trimmedManager.length < 2) {
      errors.managerName = "Manager name must be at least 2 characters.";
    }

    if (!trimmedPhone) {
      errors.managerPhone = "Contact phone number is required.";
    } else if (trimmedPhone.length < 7) {
      errors.managerPhone = "Please provide a valid phone number.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("companyName", companyName.trim());
      formData.append("managerName", managerName.trim());
      formData.append("managerPhone", managerPhone.trim());
      if (registrationDate) {
        formData.append("date", new Date(registrationDate).toISOString());
      }
      if (selectedFile) {
        formData.append("document", selectedFile);
      }

      if (companyToEdit) {
        await companyService.updateCompany(companyToEdit.id, formData);
        toast.success(
          `Company "${companyName.trim()}" updated successfully`
        );
      } else {
        await companyService.createCompany(formData);
        toast.success(
          `Company "${companyName.trim()}" registered successfully`
        );
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SlidingDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={
        companyToEdit ? "Edit Company Directory Record" : "Register New Company"
      }
      subtitle={
        companyToEdit
          ? "Update organization details, management contacts, and brand logo or document."
          : "Register a brand client with management contact details and logo or registration document."
      }
      widthClass="sm:max-w-xl lg:w-[48vw] lg:max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Company Name */}
        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
            Company / Organization Name <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={companyName}
              onChange={(e) => {
                setCompanyName(e.target.value);
                if (fieldErrors.companyName)
                  setFieldErrors((p) => ({ ...p, companyName: "" }));
              }}
              placeholder="e.g. Nana Creatives, Safaricom Ethiopia"
              className={`w-full h-11 pl-10 pr-4 rounded-xl border text-xs font-semibold text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400 ${
                fieldErrors.companyName
                  ? "border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
              }`}
            />
          </div>
          {fieldErrors.companyName ? (
            <p className="text-[11px] text-red-500 mt-1.5 font-medium">
              {fieldErrors.companyName}
            </p>
          ) : (
            <p className="text-[11px] text-gray-400 mt-1.5">
              Official registered entity name.
            </p>
          )}
        </div>

        {/* Manager Name & Phone Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
              Manager Full Name <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={managerName}
                onChange={(e) => {
                  setManagerName(e.target.value);
                  if (fieldErrors.managerName)
                    setFieldErrors((p) => ({ ...p, managerName: "" }));
                }}
                placeholder="e.g. Nahom Ketema"
                className={`w-full h-11 pl-10 pr-4 rounded-xl border text-xs font-semibold text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400 ${
                  fieldErrors.managerName
                    ? "border-red-500 focus:ring-1 focus:ring-red-500"
                    : "border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
                }`}
              />
            </div>
            {fieldErrors.managerName && (
              <p className="text-[11px] text-red-500 mt-1.5 font-medium">
                {fieldErrors.managerName}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
              Manager Phone <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="tel"
                value={managerPhone}
                onChange={(e) => {
                  setManagerPhone(e.target.value);
                  if (fieldErrors.managerPhone)
                    setFieldErrors((p) => ({ ...p, managerPhone: "" }));
                }}
                placeholder="e.g. +251911223344"
                className={`w-full h-11 pl-10 pr-4 rounded-xl border text-xs font-semibold text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400 ${
                  fieldErrors.managerPhone
                    ? "border-red-500 focus:ring-1 focus:ring-red-500"
                    : "border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
                }`}
              />
            </div>
            {fieldErrors.managerPhone && (
              <p className="text-[11px] text-red-500 mt-1.5 font-medium">
                {fieldErrors.managerPhone}
              </p>
            )}
          </div>
        </div>

        {/* Registration Date */}
        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
            Registration Date
          </label>
          <div className="relative">
            <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="date"
              value={registrationDate}
              onChange={(e) => setRegistrationDate(e.target.value)}
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs font-semibold text-text-primary outline-none bg-bg-app transition-all"
            />
          </div>
          <p className="text-[11px] text-gray-400 mt-1.5">
            Defaults to current date if omitted.
          </p>
        </div>

        {/* Company Logo / Registration Document Upload */}
        <div>
          <label className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2">
            Company Logo / Registration Document
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.svg,.pdf"
            onChange={(e) =>
              handleFileChange(e.target.files ? e.target.files[0] : null)
            }
            className="hidden"
          />

          {previewUrl || existingDocUrl ? (
            <div className="relative p-4 rounded-2xl bg-bg-app border border-border-subtle flex items-center gap-4">
              {previewUrl ? (
                <div className="w-16 h-16 rounded-xl overflow-hidden border border-border-subtle bg-bg-surface shrink-0 relative flex items-center justify-center">
                  <Image
                    src={previewUrl}
                    alt="Upload Preview"
                    fill
                    sizes="64px"
                    className="object-contain p-1"
                    unoptimized
                  />
                </div>
              ) : isImageUrl(existingDocUrl) && existingDocUrl ? (
                <div className="w-16 h-16 rounded-xl overflow-hidden border border-border-subtle bg-bg-surface shrink-0 relative flex items-center justify-center">
                  <Image
                    src={existingDocUrl}
                    alt="Company Document"
                    fill
                    sizes="64px"
                    className="object-contain p-1"
                    unoptimized
                  />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-xl bg-brand-primary/10 text-brand-primary dark:text-brand-accent flex items-center justify-center shrink-0">
                  <FileText className="w-8 h-8" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-text-primary truncate">
                  {selectedFile ? selectedFile.name : "Registered Document"}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {selectedFile
                    ? `${(selectedFile.size / 1024).toFixed(1)} KB`
                    : "File stored in cloud storage"}
                </p>

                <div className="flex items-center gap-3 mt-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[36px] text-[11px] font-bold text-brand-primary dark:text-brand-accent hover:underline cursor-pointer"
                  >
                    Replace File
                  </button>
                  <span className="text-gray-300">|</span>
                  <button
                    type="button"
                    onClick={handleRemoveFile}
                    className="min-h-[36px] text-[11px] font-bold text-red-500 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRemoveFile}
                aria-label="Remove file"
                className="min-w-[44px] min-h-[44px] rounded-xl text-gray-400 hover:text-red-500 transition-colors flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`p-6 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 ${
                isDragOver
                  ? "border-brand-accent bg-brand-accent/5"
                  : "border-border-subtle hover:border-brand-accent/50 bg-bg-app hover:bg-border-subtle/20"
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-brand-primary/10 text-brand-accent flex items-center justify-center mb-3">
                <UploadCloud className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-text-primary">
                Click to browse or drag &amp; drop logo or document
              </p>
              <p className="text-[11px] text-gray-400 mt-1">
                Supported formats: PNG, JPG, WEBP, SVG, PDF (Max 5MB)
              </p>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="pt-6 border-t border-border-subtle flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-5 py-2.5 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 min-h-[44px]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Company...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{companyToEdit ? "Save Changes" : "Register Company"}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </SlidingDrawer>
  );
}
