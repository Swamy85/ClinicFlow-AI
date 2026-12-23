
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, LogOut, LayoutDashboard } from "lucide-react";
import Logo from "../common/Logo";
import useAuth from "../../hooks/useAuth";
import "./Navbar.css";

const navLinks = [
  { label: "Home", id: "home" },
  { label: "About", id: "about" },
  { label: "Services", id: "services" },
  { label: "Specialties", id: "specialties" },
  { label: "Doctors", id: "doctors" },
  { label: "Contact", id: "contact" },
];

const portalPaths = {
  patient: "/patient/dashboard",
  doctor: "/doctor/dashboard",
  staff: "/staff/dashboard",
  admin: "/admin/dashboard",
};

function Navbar() {
  const [menuOpenLocationKey, setMenuOpenLocationKey] = useState(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("home");

  const menuToggleRef = useRef(null);
  const activeScrollTargetRef = useRef(null);

  const location = useLocation();
  const navigate = useNavigate();

  const { user, status, isAuthenticated, logout } = useAuth();

  const isMenuOpen = menuOpenLocationKey === location.key;
  const isHomePage = location.pathname === "/";
  const portalPath = portalPaths[user?.role] || "/";

  const closeMenu = () => {
    setMenuOpenLocationKey(null);
  };

  const handleSectionNavigation = (event, sectionId) => {
    event.preventDefault();
    closeMenu();

    activeScrollTargetRef.current = sectionId;
    setActiveSection(sectionId);

    const targetHash = `#${sectionId}`;

    if (location.pathname !== "/" || location.hash !== targetHash) {
      navigate(`/${targetHash}`);
      return;
    }

    document
      .getElementById(sectionId)
      ?.scrollIntoView({ behavior: "smooth" });
  };

  const handleMobileSectionNavigation = (event, sectionId) => {
    handleSectionNavigation(event, sectionId);
    menuToggleRef.current?.focus();
  };

  const handleLogout = async () => {
    closeMenu();

    try {
      await logout();
    } catch {
      // Local authentication state is cleared by AuthContext.
    } finally {
      navigate("/", { replace: true });
    }
  };

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    handleScroll();

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useEffect(() => {
    if (location.pathname !== "/") {
      return;
    }

    const sections = navLinks
      .map((link) => document.getElementById(link.id))
      .filter(Boolean);

    if (!sections.length) {
      return;
    }

    const updateActiveSection = () => {
      const activationLine = window.innerHeight * 0.35;

      const requestedSection = sections.find(
        (section) => section.id === activeScrollTargetRef.current
      );

      if (requestedSection) {
        const bounds = requestedSection.getBoundingClientRect();

        if (
          bounds.top > activationLine ||
          bounds.bottom <= activationLine
        ) {
          setActiveSection(requestedSection.id);
          return;
        }

        activeScrollTargetRef.current = null;
      }

      const active =
        sections.find((section) => {
          const bounds = section.getBoundingClientRect();

          return (
            bounds.top <= activationLine &&
            bounds.bottom > activationLine
          );
        }) ||
        sections
          .filter(
            (section) =>
              section.getBoundingClientRect().top <= activationLine
          )
          .at(-1) ||
        sections[0];

      setActiveSection(active.id);
    };

    const handleScrollEnd = () => {
      activeScrollTargetRef.current = null;
      updateActiveSection();
    };

    updateActiveSection();

    window.addEventListener("scroll", updateActiveSection, {
      passive: true,
    });

    window.addEventListener("resize", updateActiveSection);
    window.addEventListener("scrollend", handleScrollEnd);

    return () => {
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
      window.removeEventListener("scrollend", handleScrollEnd);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!isMenuOpen) return undefined;

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setMenuOpenLocationKey(null);
        menuToggleRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isMenuOpen]);

  const renderAuthenticationLinks = (isMobile = false) => {
    if (status === "loading") {
      return null;
    }

    if (isAuthenticated) {
      return (
        <>
          <Link
            className={
              isMobile
                ? "navbar__mobile-portal"
                : "navbar__portal"
            }
            to={portalPath}
            onClick={isMobile ? closeMenu : undefined}
            tabIndex={isMobile && !isMenuOpen ? -1 : undefined}
          >
            <LayoutDashboard size={16} aria-hidden="true" />
            My Portal
          </Link>

          <button
            type="button"
            className={
              isMobile
                ? "navbar__mobile-logout"
                : "navbar__logout"
            }
            onClick={handleLogout}
            tabIndex={isMobile && !isMenuOpen ? -1 : undefined}
          >
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </>
      );
    }

    return (
      <>
        <Link
          className={
            isMobile
              ? "navbar__mobile-login"
              : "navbar__login"
          }
          to="/login"
          onClick={isMobile ? closeMenu : undefined}
          tabIndex={isMobile && !isMenuOpen ? -1 : undefined}
        >
          Login
        </Link>

        <Link
          className={
            isMobile
              ? "navbar__mobile-register"
              : "navbar__register"
          }
          to="/register"
          onClick={isMobile ? closeMenu : undefined}
          tabIndex={isMobile && !isMenuOpen ? -1 : undefined}
        >
          Create Account
        </Link>
      </>
    );
  };

  return (
    <header
      className={`site-navbar ${
        isScrolled ? "site-navbar--scrolled" : ""
      }`}
    >
      <div className="navbar__inner container">
        <div className="navbar__brand">
          <Logo size="small" />
        </div>

        {/* Desktop navigation */}
        <nav
          className="navbar__links"
          aria-label="Main navigation"
        >
          {navLinks.map((link) => (
            <Link
              key={link.id}
              to={`/#${link.id}`}
              className={
                isHomePage && activeSection === link.id
                  ? "active"
                  : ""
              }
              aria-current={
                isHomePage && activeSection === link.id
                  ? "location"
                  : undefined
              }
              onClick={(event) =>
                handleSectionNavigation(event, link.id)
              }
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Desktop authentication buttons */}
        <div className="navbar__actions">
          {renderAuthenticationLinks()}
        </div>

        {/* Mobile menu toggle */}
        <button
          ref={menuToggleRef}
          type="button"
          className="navbar__menu-toggle"
          onClick={() =>
            setMenuOpenLocationKey(isMenuOpen ? null : location.key)
          }
          aria-label={
            isMenuOpen
              ? "Close navigation menu"
              : "Open navigation menu"
          }
          aria-expanded={isMenuOpen}
          aria-controls="mobile-navigation"
        >
          {isMenuOpen ? (
            <X size={24} aria-hidden="true" />
          ) : (
            <Menu size={24} aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile navigation */}
      <nav
        id="mobile-navigation"
        className={`navbar__mobile-menu ${
          isMenuOpen ? "is-open" : ""
        }`}
        aria-label="Mobile navigation"
        aria-hidden={!isMenuOpen}
        inert={!isMenuOpen}
      >
        {navLinks.map((link) => (
          <Link
            key={link.id}
            to={`/#${link.id}`}
            className={
              isHomePage && activeSection === link.id
                ? "active"
                : ""
            }
            aria-current={
              isHomePage && activeSection === link.id
                ? "location"
                : undefined
            }
            onClick={(event) =>
              handleMobileSectionNavigation(event, link.id)
            }
            tabIndex={isMenuOpen ? 0 : -1}
          >
            {link.label}
          </Link>
        ))}

        <div className="navbar__mobile-auth">
          {renderAuthenticationLinks(true)}
        </div>
      </nav>
    </header>
  );
}

export default Navbar;
