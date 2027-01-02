import Image from "next/image";
import Link from "next/link";

import UserMenuDesktop from "@/components/layout/navbar/UserMenuDesktop";

import logoImage from "@/assets/logo.png";

const AdminHeader = () => (
  <header className="relative z-50 flex items-center gap-3 bg-alveus-green-900 px-4 py-2 text-white">
    <Link href="/" aria-label="Alveus Sanctuary" className="shrink-0">
      <Image
        src={logoImage}
        alt=""
        width={40}
        height={40}
        className="size-10 object-contain"
      />
    </Link>
    <Link href="/admin/dashboard" className="text-xl font-semibold">
      Admin
    </Link>
    <div className="ml-auto">
      <UserMenuDesktop />
    </div>
  </header>
);

export default AdminHeader;
