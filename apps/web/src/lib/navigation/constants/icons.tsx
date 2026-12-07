import type { ReactNode } from 'react';
import type { StaticImageData } from 'next/image';
import {
  Calendar,
  CalendarDays,
  CalendarCog,
  ChefHat,
  CircleHelp,
  DollarSign,
  FileText,
  Headset,
  Home,
  Landmark,
  LayoutGrid,
  LogOut,
  Package,
  Percent,
  Ruler,
  Tags,
  ReceiptText,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';
import { TbCalendarTime } from 'react-icons/tb';
import optionCalendarIcon from '@/assets/icons/option_calendar_icon.svg';
import optionPaymentIcon from '@/assets/icons/option_payment_icon.svg';
import optionGenericIcon from '@/assets/icons/option_generic_icon.svg';

const iconSize = 18;

export const IconMap: Record<string, ReactNode> = {
  home: <Home size={iconSize} />,
  calendar: <Calendar size={iconSize} />,
  events: <CalendarDays size={iconSize} />,
  clients: <Users size={iconSize} />,
  payments: <Wallet size={iconSize} />,
  invoices: <FileText size={iconSize} />,
  quotes: <ReceiptText size={iconSize} />,
  pipeline: <Workflow size={iconSize} />,
  staff: <ChefHat size={iconSize} />,
  catalog: <Package size={iconSize} />,
  prices: <DollarSign size={iconSize} />,
  unitsOfMeasure: <Ruler size={iconSize} />,
  chargeTypes: <Percent size={iconSize} />,
  paymentMethods: <Landmark size={iconSize} />,
  productCategories: <Tags size={iconSize} />,
  eventTypes: <CalendarCog size={iconSize} />,
  rescheduleReasons: <TbCalendarTime size={iconSize} />,
  settings: <Settings size={iconSize} />,
  more: <LayoutGrid size={iconSize} />,
  users: <UserCog size={iconSize} />,
  roles: <ShieldCheck size={iconSize} />,
  faq: <CircleHelp size={iconSize} />,
  support: <Headset size={iconSize} />,
  logout: <LogOut size={iconSize} />,
};

export const IconCardOptionsMap: Record<string, StaticImageData> = {
  calendar: optionCalendarIcon,
  events: optionCalendarIcon,
  clients: optionGenericIcon,
  payments: optionPaymentIcon,
  invoices: optionPaymentIcon,
  staff: optionGenericIcon,
  catalog: optionGenericIcon,
  unitsOfMeasure: optionGenericIcon,
  chargeTypes: optionGenericIcon,
  paymentMethods: optionPaymentIcon,
  productCategories: optionGenericIcon,
  eventTypes: optionGenericIcon,
  rescheduleReasons: optionGenericIcon,
  settings: optionGenericIcon,
  users: optionGenericIcon,
  roles: optionGenericIcon,
};
