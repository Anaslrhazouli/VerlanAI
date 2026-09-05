import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Isole les tests navigateur locaux du serveur utilisé pour développer.
  distDir: process.env.VERLAN_UI_TEST === "1" ? ".next/ui-test" : ".next",
};

export default nextConfig;
