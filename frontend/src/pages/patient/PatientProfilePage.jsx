import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CircleUserRound,
  Camera,
  CalendarDays,
  ChevronRight,
  HeartHandshake,
  LogOut,
  Mail,
  Pencil,
  Phone,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import api from "../../services/api";

import "./PatientProfilePage.css";

const EMPTY_CONTACT = { name: "", relationship: "", phone: "" };

const normalizeText = (value) => value.trim().replace(/\s+/g, " ");
const formatProfileDate = (value) => {
  if (!value) return "Not added";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? "Not added"
    : new Intl.DateTimeFormat(undefined, { day: "numeric", month: "long", year: "numeric" }).format(date);
};
const formatAppointmentDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(date);
};
const formatAppointmentTime = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
};

const validateContact = (contact) => {
  const errors = {};
  const name = normalizeText(contact.name);
  const relationship = normalizeText(contact.relationship);
  const phone = normalizeText(contact.phone);
  const digitCount = phone.replace(/\D/g, "").length;

  if (!name) errors.name = "Enter the emergency contact's name.";
  else if (name.length > 100) errors.name = "Name must be 100 characters or fewer.";

  if (!relationship) errors.relationship = "Enter their relationship to you.";
  else if (relationship.length > 60) {
    errors.relationship = "Relationship must be 60 characters or fewer.";
  }

  if (!/^\+?[0-9().\-\s]+$/.test(phone) || digitCount < 7 || digitCount > 15) {
    errors.phone = "Enter a valid phone number with 7 to 15 digits.";
  } else if (phone.length > 25) {
    errors.phone = "Phone number must be 25 characters or fewer.";
  }

  return { errors, values: { name, relationship, phone } };
};

function PatientProfilePage() {
  const { user, logout, updateProfilePhotoUrl, updateUserProfile } = useAuth();
  const navigate = useNavigate();
  const fullName = user?.fullName?.trim();
  const email = user?.email?.trim();
  const [emergencyContact, setEmergencyContact] = useState(null);
  const [loadingContact, setLoadingContact] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(EMPTY_CONTACT);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(user?.fullName || "");
  const [profileDateOfBirth, setProfileDateOfBirth] = useState(user?.dateOfBirth || "");
  const [profileBloodGroup, setProfileBloodGroup] = useState(user?.bloodGroup || "");
  const [profileFieldErrors, setProfileFieldErrors] = useState({});
  const [profileSaveError, setProfileSaveError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [nextAppointment, setNextAppointment] = useState(null);
  const [nextAppointmentLoading, setNextAppointmentLoading] = useState(true);
  const [nextAppointmentError, setNextAppointmentError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingClear, setIsConfirmingClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearError, setClearError] = useState("");
  const [photo, setPhoto] = useState(() =>
    user?.profilePhotoUrl ? { url: user.profilePhotoUrl } : null
  );
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoFile, setPhotoFile] = useState(null);
  const [photoLoading, setPhotoLoading] = useState(true);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoProgress, setPhotoProgress] = useState(0);
  const [photoMessage, setPhotoMessage] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [confirmPhotoRemove, setConfirmPhotoRemove] = useState(false);
  const photoInputRef = useRef(null);
  const submitLock = useRef(false);
  const profileSubmitLock = useRef(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      // AuthContext clears local state even if the logout request fails.
    }
    navigate("/login", { replace: true });
  };

  useEffect(() => {
    const controller = new AbortController();
    api.get("/appointments/upcoming", { signal: controller.signal })
      .then((response) => {
        const appointments = response.data?.data?.appointments;
        setNextAppointment(Array.isArray(appointments) ? appointments[0] || null : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setNextAppointment(null);
          setNextAppointmentError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setNextAppointmentLoading(false);
      });
    return () => controller.abort();
  }, []);

  const beginProfileEditing = () => {
    setProfileName(user?.fullName || "");
    setProfileDateOfBirth(user?.dateOfBirth || "");
    setProfileBloodGroup(user?.bloodGroup || "");
    setProfileFieldErrors({});
    setProfileSaveError("");
    setProfileSuccess("");
    setIsEditingProfile(true);
  };

  const cancelProfileEditing = () => {
    setProfileName(user?.fullName || "");
    setProfileDateOfBirth(user?.dateOfBirth || "");
    setProfileBloodGroup(user?.bloodGroup || "");
    setProfileFieldErrors({});
    setProfileSaveError("");
    setIsEditingProfile(false);
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    if (profileSubmitLock.current) return;
    const normalizedName = profileName.trim().replace(/\s+/g, " ");
    const errors = {};
    if (normalizedName.length < 2) errors.fullName = "Full name must contain at least 2 characters.";
    else if (normalizedName.length > 100) errors.fullName = "Full name must be 100 characters or fewer.";
    if (profileDateOfBirth && profileDateOfBirth > new Date().toISOString().slice(0, 10)) {
      errors.dateOfBirth = "Date of birth cannot be in the future.";
    }
    setProfileFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setProfileSaveError("");
    setProfileSuccess("");
    profileSubmitLock.current = true;
    setIsSavingProfile(true);
    try {
      const response = await api.patch("/patients/me/profile", {
        fullName: normalizedName,
        dateOfBirth: profileDateOfBirth,
        bloodGroup: profileBloodGroup,
      });
      const savedUser = response.data?.data?.user;
      if (!savedUser || typeof savedUser.fullName !== "string") {
        throw new Error("Invalid profile response");
      }
      setProfileName(savedUser.fullName);
      setProfileDateOfBirth(savedUser.dateOfBirth || "");
      setProfileBloodGroup(savedUser.bloodGroup || "");
      updateUserProfile(savedUser);
      setIsEditingProfile(false);
      setProfileSuccess("Profile updated successfully.");
    } catch (error) {
      const serverErrors = {};
      error.response?.data?.errors?.forEach(({ field }) => {
        if (field === "fullName") serverErrors.fullName = "Check the name and try again.";
        if (field === "dateOfBirth") serverErrors.dateOfBirth = "Enter a valid date of birth.";
        if (field === "bloodGroup") serverErrors.bloodGroup = "Choose a listed blood group.";
      });
      setProfileFieldErrors(serverErrors);
      if (!Object.keys(serverErrors).length) setProfileSaveError("We couldn't save your profile. Please try again.");
    } finally {
      profileSubmitLock.current = false;
      setIsSavingProfile(false);
    }
  };

  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  useEffect(() => {
    const controller = new AbortController();
    api.get("/patients/me/profile-photo", { signal: controller.signal })
      .then((response) => setPhoto(response.data?.data?.photo || null))
      .catch(() => {
        if (!controller.signal.aborted) setPhotoError("We couldn't load your profile photo. You can still choose a new one.");
      })
      .finally(() => { if (!controller.signal.aborted) setPhotoLoading(false); });
    return () => controller.abort();
  }, []);

  const handlePhotoSelect = (event) => {
    const selected = event.target.files?.[0] || null;
    event.target.value = "";
    setPhotoError("");
    setPhotoMessage("");
    if (!selected) return;
    if (!new Set(["image/jpeg", "image/png", "image/webp"]).has(selected.type)) {
      setPhotoFile(null);
      setPhotoPreview("");
      setPhotoError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setPhotoFile(null);
      setPhotoPreview("");
      setPhotoError("Choose an image that is 5 MB or smaller.");
      return;
    }
    setPhotoPreview(URL.createObjectURL(selected));
    setPhotoFile(selected);
  };

  const handlePhotoUpload = async () => {
    if (!photoFile || photoBusy) return;
    setPhotoBusy(true);
    setPhotoProgress(0);
    setPhotoError("");
    setPhotoMessage("");
    const body = new FormData();
    body.append("photo", photoFile);
    try {
      const response = await api.post("/patients/me/profile-photo", body, {
        withCredentials: true,
        onUploadProgress: (event) => {
          if (event.total) setPhotoProgress(Math.round((event.loaded / event.total) * 100));
        },
      });
      setPhoto(response.data?.data?.photo || null);
      setPhotoFile(null);
      setPhotoPreview("");
      setPhotoMessage("Profile photo saved.");
      updateProfilePhotoUrl(response.data?.data?.photo?.url || null);
    } catch (error) {
      const message = error.response?.data?.message || "We couldn't save your photo. Please try again.";
      const providerMessage = error.response?.data?.providerMessage;
      setPhotoError(providerMessage ? `${message} (${providerMessage})` : message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const handlePhotoRemove = async () => {
    if (photoBusy) return;
    setPhotoBusy(true);
    setPhotoError("");
    setPhotoMessage("");
    try {
      await api.delete("/patients/me/profile-photo");
      setPhoto(null);
      setPhotoFile(null);
      setPhotoPreview("");
      setConfirmPhotoRemove(false);
      setPhotoMessage("Profile photo removed.");
      updateProfilePhotoUrl(null);
    } catch {
      setPhotoError("We couldn't remove your photo. Please try again.");
    } finally {
      setPhotoBusy(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    const loadEmergencyContact = async () => {
      setLoadingContact(true);
      setLoadError("");

      try {
        const response = await api.get("/patients/me/emergency-contact", {
          signal: controller.signal,
        });
        const result = response.data?.data?.emergencyContact;

        if (
          result !== null &&
          (!result ||
            typeof result.name !== "string" ||
            typeof result.relationship !== "string" ||
            typeof result.phone !== "string")
        ) {
          throw new Error("Invalid emergency contact response");
        }

        setEmergencyContact(result);
        setFormData(result || EMPTY_CONTACT);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Unable to load emergency contact", {
          status: error.response?.status,
          code: error.code,
        });
        setLoadError("We couldn't load your emergency contact. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoadingContact(false);
      }
    };

    loadEmergencyContact();
    return () => controller.abort();
  }, [retryCount]);

  const beginEditing = () => {
    setFormData(emergencyContact || EMPTY_CONTACT);
    setFieldErrors({});
    setSaveError("");
    setSuccessMessage("");
    setIsConfirmingClear(false);
    setClearError("");
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setFormData(emergencyContact || EMPTY_CONTACT);
    setFieldErrors({});
    setSaveError("");
    setIsEditing(false);
  };

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
    setSaveError("");
    setSuccessMessage("");
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (submitLock.current) return;

    const validation = validateContact(formData);
    setFieldErrors(validation.errors);
    setSaveError("");
    setSuccessMessage("");
    if (Object.keys(validation.errors).length > 0) return;

    submitLock.current = true;
    setIsSaving(true);

    try {
      const response = await api.put(
        "/patients/me/emergency-contact",
        validation.values
      );
      const savedContact = response.data?.data?.emergencyContact;
      if (
        !savedContact ||
        typeof savedContact.name !== "string" ||
        typeof savedContact.relationship !== "string" ||
        typeof savedContact.phone !== "string"
      ) {
        throw new Error("Invalid emergency contact response");
      }

      setEmergencyContact(savedContact);
      setFormData(savedContact);
      setIsEditing(false);
      setSuccessMessage("Emergency contact saved.");
    } catch (error) {
      console.error("Unable to save emergency contact", {
        status: error.response?.status,
        code: error.code,
      });

      if (error.response?.status === 400 && Array.isArray(error.response.data?.errors)) {
        const serverErrors = {};
        error.response.data.errors.forEach(({ field }) => {
          if (field === "name") serverErrors.name = "Check the contact name and try again.";
          if (field === "relationship") {
            serverErrors.relationship = "Check the relationship and try again.";
          }
          if (field === "phone") serverErrors.phone = "Check the phone number and try again.";
        });
        setFieldErrors(serverErrors);
        if (Object.keys(serverErrors).length > 0) return;
      }

      setSaveError("We couldn't save these details. Please try again.");
    } finally {
      submitLock.current = false;
      setIsSaving(false);
    }
  };

  const handleClear = async () => {
    if (submitLock.current) return;

    submitLock.current = true;
    setIsClearing(true);
    setClearError("");
    setSuccessMessage("");

    try {
      const response = await api.delete("/patients/me/emergency-contact");
      if (response.data?.data?.emergencyContact !== null) {
        throw new Error("Invalid emergency contact response");
      }

      setEmergencyContact(null);
      setFormData(EMPTY_CONTACT);
      setIsEditing(false);
      setIsConfirmingClear(false);
      setSuccessMessage("Emergency contact removed.");
    } catch (error) {
      console.error("Unable to remove emergency contact", {
        status: error.response?.status,
        code: error.code,
      });
      setClearError("We couldn't remove this contact. Please try again.");
    } finally {
      submitLock.current = false;
      setIsClearing(false);
    }
  };

  return (
    <main className="patient-profile">
      <header className="patient-profile__header">
        <Link to="/patient/dashboard" className="patient-profile__brand">
          <span className="patient-profile__brand-icon" aria-hidden="true">
            <CircleUserRound size={22} />
          </span>
          <span>
            <strong>ClinicFlow</strong>
            <small>Patient Portal</small>
          </span>
        </Link>

        <div className="patient-profile__header-actions">
          <PatientPortalHeaderActions profileHref="/patient/dashboard" />
          <Link to="/patient/dashboard" className="patient-profile__back-link">
            <ArrowLeft size={17} aria-hidden="true" />
            Back to dashboard
          </Link>
          <button
            type="button"
            className="patient-profile__secondary-button patient-profile__logout-button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            aria-label={isLoggingOut ? "Logging out" : "Log out"}
            title="Log out"
          >
            <LogOut size={16} aria-hidden="true" />
            <span className="patient-profile__logout-label">
              {isLoggingOut ? "Logging out…" : "Log out"}
            </span>
          </button>
        </div>
      </header>

      <div className="patient-profile__content">
        <div className="patient-profile__intro">
          <span className="patient-profile__eyebrow">PATIENT PROFILE</span>
          <h1>Personal information</h1>
          <p>Review the personal information available on your account.</p>
        </div>

        <div className="patient-profile__overview-grid">
          <section className="patient-profile__card patient-profile__identity-card" aria-labelledby="patient-profile-title">
            <div className="patient-profile__identity-top">
              <div className="patient-profile__identity-avatar" aria-hidden="true">
                {photo?.url || user?.profilePhotoUrl ? <img src={photo?.url || user.profilePhotoUrl} alt="" /> : <CircleUserRound size={46} />}
              </div>
              <div className="patient-profile__identity-copy">
                <span className="patient-profile__eyebrow">PATIENT PROFILE</span>
                <h2 id="patient-profile-title">{fullName || "Your profile"}</h2>
                <p>Patient ID · <strong>{user?.id ? `CF-${String(user.id).toUpperCase()}` : "Unavailable"}</strong></p>
              </div>
              {!isEditingProfile && (
                <button type="button" className="patient-profile__secondary-button patient-profile__edit-button" onClick={beginProfileEditing}>
                  <Pencil size={16} aria-hidden="true" /> Edit profile
                </button>
              )}
            </div>
            {profileSuccess && <p className="patient-profile__success" role="status"><CheckCircle2 size={17} aria-hidden="true" />{profileSuccess}</p>}
            {isEditingProfile ? (
              <form className="patient-profile__emergency-form" onSubmit={handleProfileSave} noValidate>
                <div className="patient-profile__profile-form-grid">
                  <div className="patient-profile__form-field">
                    <label htmlFor="patient-profile-full-name">Full name</label>
                    <input id="patient-profile-full-name" name="fullName" type="text" autoComplete="name" maxLength={100} value={profileName} onChange={(event) => { setProfileName(event.target.value); setProfileFieldErrors((current) => ({ ...current, fullName: "" })); setProfileSaveError(""); setProfileSuccess(""); }} aria-invalid={Boolean(profileFieldErrors.fullName)} aria-describedby={profileFieldErrors.fullName ? "patient-profile-name-error" : undefined} disabled={isSavingProfile} />
                    {profileFieldErrors.fullName && <span className="patient-profile__field-error" id="patient-profile-name-error">{profileFieldErrors.fullName}</span>}
                  </div>
                  <div className="patient-profile__form-field">
                    <label htmlFor="patient-profile-dob">Date of birth</label>
                    <input id="patient-profile-dob" name="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} value={profileDateOfBirth} onChange={(event) => { setProfileDateOfBirth(event.target.value); setProfileFieldErrors((current) => ({ ...current, dateOfBirth: "" })); setProfileSaveError(""); }} aria-invalid={Boolean(profileFieldErrors.dateOfBirth)} aria-describedby={profileFieldErrors.dateOfBirth ? "patient-profile-dob-error" : undefined} disabled={isSavingProfile} />
                    {profileFieldErrors.dateOfBirth && <span className="patient-profile__field-error" id="patient-profile-dob-error">{profileFieldErrors.dateOfBirth}</span>}
                  </div>
                  <div className="patient-profile__form-field">
                    <label htmlFor="patient-profile-blood-group">Blood group</label>
                    <select id="patient-profile-blood-group" name="bloodGroup" value={profileBloodGroup} onChange={(event) => { setProfileBloodGroup(event.target.value); setProfileFieldErrors((current) => ({ ...current, bloodGroup: "" })); setProfileSaveError(""); }} aria-invalid={Boolean(profileFieldErrors.bloodGroup)} aria-describedby={profileFieldErrors.bloodGroup ? "patient-profile-blood-error" : undefined} disabled={isSavingProfile}>
                      <option value="">Select blood group</option>
                      {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((group) => <option key={group} value={group}>{group}</option>)}
                    </select>
                    {profileFieldErrors.bloodGroup && <span className="patient-profile__field-error" id="patient-profile-blood-error">{profileFieldErrors.bloodGroup}</span>}
                  </div>
                </div>
                {profileSaveError && <p className="patient-profile__form-error" role="alert">{profileSaveError}</p>}
                <div className="patient-profile__form-actions">
                  <button type="submit" className="patient-profile__primary-button" disabled={isSavingProfile}>{isSavingProfile ? "Saving…" : "Save profile"}</button>
                  <button type="button" className="patient-profile__secondary-button" onClick={cancelProfileEditing} disabled={isSavingProfile}><X size={16} aria-hidden="true" />Cancel</button>
                </div>
              </form>
            ) : (
              <div className="patient-profile__identity-facts">
                <div><span>Date of birth</span><strong>{formatProfileDate(user?.dateOfBirth)}</strong></div>
                <div><span>Blood group</span><strong>{user?.bloodGroup || "Not added"}</strong></div>
              </div>
            )}
          </section>

          <section className="patient-profile__card patient-profile__next-visit-card" aria-labelledby="patient-next-visit-title">
            <div className="patient-profile__card-heading">
              <span className="patient-profile__icon" aria-hidden="true"><CalendarDays size={20} /></span>
              <div><h2 id="patient-next-visit-title">Next appointment</h2><p>Your upcoming care</p></div>
            </div>
            {nextAppointmentLoading ? (
              <div className="patient-profile__state" role="status">Loading appointment…</div>
            ) : nextAppointmentError ? (
              <div className="patient-profile__next-visit-empty" role="status">
                <p>We couldn't load your upcoming appointment.</p>
                <Link to="/patient/dashboard#patient-dashboard-upcoming-appointments" className="patient-profile__visit-link">View appointments <ChevronRight size={15} aria-hidden="true" /></Link>
              </div>
            ) : nextAppointment ? (
              <div className="patient-profile__next-visit-details">
                <strong>{nextAppointment.doctor?.name ? `Dr. ${nextAppointment.doctor.name}` : "Your appointment"}</strong>
                <span>{formatAppointmentDate(nextAppointment.scheduledAt)}</span>
                <span>{formatAppointmentTime(nextAppointment.scheduledAt)} · {nextAppointment.status}</span>
                <Link to="/patient/dashboard#patient-dashboard-upcoming-appointments" className="patient-profile__visit-link">View appointments <ChevronRight size={15} aria-hidden="true" /></Link>
              </div>
            ) : (
              <div className="patient-profile__next-visit-empty">
                <p>No upcoming appointments yet.</p>
                <Link to="/patient/doctors" className="patient-profile__visit-link">Find a doctor <ChevronRight size={15} aria-hidden="true" /></Link>
              </div>
            )}
          </section>
        </div>

        <section className="patient-profile__card patient-profile__photo-card" aria-labelledby="patient-photo-title">
          <div className="patient-profile__card-heading">
            <span className="patient-profile__icon" aria-hidden="true"><Camera size={20} /></span>
            <div><h2 id="patient-photo-title">Profile photo</h2><p>Choose a photo to personalize your patient portal.</p></div>
          </div>
          <div className="patient-profile__photo-content">
            <div className="patient-profile__photo-frame" aria-label={photoPreview || photo?.url ? "Profile photo preview" : "Default profile avatar"}>
              {photoPreview || photo?.url ? <img src={photoPreview || photo.url} alt="Your profile" /> : <CircleUserRound size={52} aria-hidden="true" />}
              {photoLoading && <span className="patient-profile__photo-loading" role="status">Loading photo…</span>}
            </div>
            <div className="patient-profile__photo-actions">
              <p className="patient-profile__photo-hint">JPEG, PNG, or WebP. Maximum 5 MB.</p>
              <input ref={photoInputRef} className="patient-profile__file-input" id="patient-profile-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoSelect} disabled={photoBusy} aria-describedby="patient-photo-help" />
              <span id="patient-photo-help" className="patient-profile__sr-only">Select a JPEG, PNG, or WebP image up to 5 megabytes.</span>
              <label htmlFor="patient-profile-photo" className={`patient-profile__secondary-button patient-profile__photo-select${photoBusy ? " is-disabled" : ""}`}>
                <Camera size={16} aria-hidden="true" />{photo ? "Change photo" : "Choose photo"}
              </label>
              {photoFile && <><span className="patient-profile__photo-filename">{photoFile.name}</span><button type="button" className="patient-profile__primary-button" onClick={handlePhotoUpload} disabled={photoBusy}>{photoBusy ? `Uploading ${photoProgress}%…` : "Upload photo"}</button></>}
              {photoBusy && <progress className="patient-profile__upload-progress" max="100" value={photoProgress} aria-label="Photo upload progress" />}
              {photo && !photoFile && !confirmPhotoRemove && <button type="button" className="patient-profile__text-button patient-profile__remove-button" onClick={() => setConfirmPhotoRemove(true)} disabled={photoBusy}><Trash2 size={15} aria-hidden="true" />Remove photo</button>}
              {photo && confirmPhotoRemove && <div className="patient-profile__clear-confirm" role="alert"><span>Remove your profile photo?</span><button type="button" className="patient-profile__danger-button" onClick={handlePhotoRemove} disabled={photoBusy}>{photoBusy ? "Removing…" : "Confirm remove"}</button><button type="button" className="patient-profile__text-button" onClick={() => setConfirmPhotoRemove(false)} disabled={photoBusy}>Keep photo</button></div>}
            </div>
          </div>
          {photoMessage && <p className="patient-profile__success" role="status"><CheckCircle2 size={17} aria-hidden="true" />{photoMessage}</p>}
          {photoError && <p className="patient-profile__form-error" role="alert">{photoError}</p>}
        </section>

        <section
          className="patient-profile__card patient-profile__contact-card"
          aria-labelledby="patient-contact-title"
        >
          <div className="patient-profile__card-heading">
            <span className="patient-profile__icon" aria-hidden="true">
              <Mail size={20} />
            </span>
            <div>
              <h2 id="patient-contact-title">Contact information</h2>
              <p>Contact detail associated with your account.</p>
            </div>
          </div>

          <dl className="patient-profile__fields">
            <div className="patient-profile__field">
              <dt>Email address</dt>
              <dd>
                {email || (
                  <span className="patient-profile__missing">Not provided</span>
                )}
              </dd>
            </div>
          </dl>
          <p className="patient-profile__readonly-note">Email changes require a separate verified process.</p>
        </section>

        <section
          className="patient-profile__card patient-profile__emergency-card"
          aria-labelledby="patient-emergency-title"
        >
          <div className="patient-profile__card-heading patient-profile__emergency-heading">
            <span className="patient-profile__icon" aria-hidden="true">
              <HeartHandshake size={20} />
            </span>
            <div>
              <h2 id="patient-emergency-title">Emergency contact</h2>
              <p>Someone we can contact if you need urgent assistance.</p>
            </div>
            {!loadingContact && !loadError && !isEditing && (
              <button
                type="button"
                className="patient-profile__secondary-button patient-profile__edit-button"
                onClick={beginEditing}
              >
                {emergencyContact ? <Pencil size={16} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
                {emergencyContact ? "Edit" : "Add contact"}
              </button>
            )}
          </div>

          {successMessage && (
            <p className="patient-profile__success" role="status">
              <CheckCircle2 size={17} aria-hidden="true" />
              {successMessage}
            </p>
          )}

          {loadingContact && (
            <div className="patient-profile__state" role="status">
              <span className="patient-profile__spinner" aria-hidden="true" />
              Loading emergency contact…
            </div>
          )}

          {!loadingContact && loadError && (
            <div className="patient-profile__state patient-profile__state--error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{loadError}</span>
              <button
                type="button"
                className="patient-profile__text-button"
                onClick={() => setRetryCount((count) => count + 1)}
              >
                Try again
              </button>
            </div>
          )}

          {!loadingContact && !loadError && !isEditing && (
            emergencyContact ? (
              <>
                <dl className="patient-profile__fields patient-profile__emergency-fields">
                  <div className="patient-profile__field">
                    <dt>Contact name</dt>
                    <dd>{emergencyContact.name}</dd>
                  </div>
                  <div className="patient-profile__field">
                    <dt>Relationship</dt>
                    <dd>{emergencyContact.relationship}</dd>
                  </div>
                  <div className="patient-profile__field">
                    <dt>Phone number</dt>
                    <dd className="patient-profile__phone-value">
                      <Phone size={15} aria-hidden="true" />
                      {emergencyContact.phone}
                    </dd>
                  </div>
                </dl>
                {!isConfirmingClear ? (
                  <button
                    type="button"
                    className="patient-profile__text-button patient-profile__remove-button"
                    onClick={() => {
                      setClearError("");
                      setIsConfirmingClear(true);
                    }}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Remove emergency contact
                  </button>
                ) : (
                  <div className="patient-profile__clear-confirm" role="alert">
                    <span>Remove this emergency contact?</span>
                    <button
                      type="button"
                      className="patient-profile__danger-button"
                      onClick={handleClear}
                      disabled={isClearing}
                    >
                      {isClearing ? "Removing…" : "Confirm remove"}
                    </button>
                    <button
                      type="button"
                      className="patient-profile__text-button"
                      onClick={() => setIsConfirmingClear(false)}
                      disabled={isClearing}
                    >
                      Keep contact
                    </button>
                  </div>
                )}
                {clearError && <p className="patient-profile__form-error" role="alert">{clearError}</p>}
              </>
            ) : (
              <p className="patient-profile__empty">
                No emergency contact has been added yet.
              </p>
            )
          )}

          {!loadingContact && !loadError && isEditing && (
            <form className="patient-profile__emergency-form" onSubmit={handleSave} noValidate>
              <div className="patient-profile__form-grid">
                <div className="patient-profile__form-field">
                  <label htmlFor="emergency-contact-name">Contact name</label>
                  <input
                    id="emergency-contact-name"
                    name="name"
                    type="text"
                    autoComplete="off"
                    maxLength={100}
                    value={formData.name}
                    onChange={handleFieldChange}
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={fieldErrors.name ? "emergency-contact-name-error" : undefined}
                    disabled={isSaving}
                  />
                  {fieldErrors.name && <span className="patient-profile__field-error" id="emergency-contact-name-error">{fieldErrors.name}</span>}
                </div>

                <div className="patient-profile__form-field">
                  <label htmlFor="emergency-contact-relationship">Relationship</label>
                  <input
                    id="emergency-contact-relationship"
                    name="relationship"
                    type="text"
                    maxLength={60}
                    placeholder="For example, parent or friend"
                    value={formData.relationship}
                    onChange={handleFieldChange}
                    aria-invalid={Boolean(fieldErrors.relationship)}
                    aria-describedby={fieldErrors.relationship ? "emergency-contact-relationship-error" : undefined}
                    disabled={isSaving}
                  />
                  {fieldErrors.relationship && <span className="patient-profile__field-error" id="emergency-contact-relationship-error">{fieldErrors.relationship}</span>}
                </div>

                <div className="patient-profile__form-field">
                  <label htmlFor="emergency-contact-phone">Phone number</label>
                  <input
                    id="emergency-contact-phone"
                    name="phone"
                    type="tel"
                    autoComplete="off"
                    maxLength={25}
                    value={formData.phone}
                    onChange={handleFieldChange}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={fieldErrors.phone ? "emergency-contact-phone-error" : undefined}
                    disabled={isSaving}
                  />
                  {fieldErrors.phone && <span className="patient-profile__field-error" id="emergency-contact-phone-error">{fieldErrors.phone}</span>}
                  <small>Include a country code if you have one.</small>
                </div>
              </div>

              {saveError && <p className="patient-profile__form-error" role="alert">{saveError}</p>}

              <div className="patient-profile__form-actions">
                <button
                  type="submit"
                  className="patient-profile__primary-button"
                  disabled={isSaving}
                >
                  {isSaving ? "Saving…" : "Save emergency contact"}
                </button>
                <button
                  type="button"
                  className="patient-profile__secondary-button"
                  onClick={cancelEditing}
                  disabled={isSaving}
                >
                  <X size={16} aria-hidden="true" />
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

export default PatientProfilePage;
