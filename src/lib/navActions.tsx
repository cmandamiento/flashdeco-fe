import Image from "next/image";
import {
  CalendarDays,
  Images,
  Landmark,
  LayoutGrid,
  List,
  LogOut,
  PartyPopper,
  PanelsTopLeft,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react";

export type NavActionIconKey =
  | "crear"
  | "listar"
  | "calendario"
  | "categorias"
  | "clientes"
  | "proveedores"
  | "finanzas"
  | "galeria"
  | "mockups"
  | "eventos"
  | "logout";

export type NavAction = {
  title: string;
  href: string;
  description: string;
  iconKey: NavActionIconKey;
  isLogout?: boolean;
};

const NAV_ICON_IMAGES: Record<NavActionIconKey, string> = {
  crear: "/icons/crear.webp",
  listar: "/icons/pedidos.webp",
  calendario: "/icons/calendar.webp",
  categorias: "/icons/categorias.webp",
  clientes: "/icons/clientes.webp",
  proveedores: "/icons/proveedor.webp",
  finanzas: "/icons/finanzas.webp",
  galeria: "/icons/galeria.webp",
  mockups: "/icons/mockup.webp",
  eventos: "/icons/event-planner.webp",
  logout: "/icons/salir.webp",
};

export const NAV_ICONS: Record<NavActionIconKey, React.ReactNode> = {
  crear: <ShoppingCart className="size-5" />,
  listar: <List className="size-5" />,
  calendario: <CalendarDays className="size-5" />,
  categorias: <LayoutGrid className="size-5" />,
  clientes: <Users className="size-5" />,
  proveedores: <Truck className="size-5" />,
  finanzas: <Landmark className="size-5" />,
  galeria: <Images className="size-5" />,
  mockups: <PanelsTopLeft className="size-5" />,
  eventos: <PartyPopper className="size-5" />,
  logout: <LogOut className="size-5" />,
};

export const NAV_ICONS_LARGE: Record<NavActionIconKey, React.ReactNode> =
  Object.fromEntries(
    Object.entries(NAV_ICON_IMAGES).map(([key, src]) => [
      key,
      <Image key={key} src={src} alt="" width={512} height={512} sizes="(min-width: 768px) 25vw, 50vw" className="aspect-square h-auto w-full object-contain" />,
    ]),
  ) as Record<NavActionIconKey, React.ReactNode>;

export const NAV_ACTIONS: NavAction[] = [
  {
    title: "Crear pedido",
    href: "/crear-pedido",
    description: "Registra un nuevo pedido en el sistema",
    iconKey: "crear",
  },
  {
    title: "Listar pedidos",
    href: "/listar-pedidos",
    description: "Consulta el listado de pedidos existentes",
    iconKey: "listar",
  },
  {
    title: "Calendario",
    href: "/calendario",
    description: "Revisa los eventos de cada mes",
    iconKey: "calendario",
  },
  {
    title: "Gestión de temáticas",
    href: "/gestion-categorias",
    description: "Administra las temáticas del sistema",
    iconKey: "categorias",
  },
  {
    title: "Clientes",
    href: "/clientes",
    description: "Administra el registro de clientes",
    iconKey: "clientes",
  },
  {
    title: "Proveedores",
    href: "/proveedores",
    description: "Contactos y servicios de tus proveedores",
    iconKey: "proveedores",
  },
  {
    title: "Finanzas",
    href: "/finanzas",
    description: "Reporte de pedidos completados por mes",
    iconKey: "finanzas",
  },
  {
    title: "Galería",
    href: "/galeria",
    description: "Imágenes referenciales de las decoraciones",
    iconKey: "galeria",
  },
  {
    title: "Creador de mockups",
    href: "/mockups",
    description: "Compón ideas de decoración en una página",
    iconKey: "mockups",
  },
  {
    title: "Event planner",
    href: "/event-planner",
    description: "Planifica eventos con ítems y cotización",
    iconKey: "eventos",
  },
  {
    title: "Cerrar sesión",
    href: "/logout",
    description: "Salir de la aplicación",
    iconKey: "logout",
    isLogout: true,
  },
];
