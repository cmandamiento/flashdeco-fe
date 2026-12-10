"use client";

import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StarRating } from "@/components/ui/star-rating";
import { Textarea } from "@/components/ui/textarea";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import { formatPhone, getWhatsAppUrl } from "@/lib/phone";
import type { Provider } from "@/lib/providers";

type Form = {
  id: number | null;
  name: string;
  phone: string;
  comments: string;
  services: string[];
  rating: number | null;
};

const EMPTY_FORM: Form = {
  id: null,
  name: "",
  phone: "",
  comments: "",
  services: [],
  rating: null,
};

const normalize = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const addService = (services: string[], value: string) => {
  const service = value.trim();
  return !service || services.includes(service)
    ? services
    : [...services, service];
};

export default function ProveedoresPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [serviceInput, setServiceInput] = useState("");
  const [formError, setFormError] = useState("");
  const [toDelete, setToDelete] = useState<Provider | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchProviders = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/providers`, {
        headers: getAuthHeaders(),
        credentials: "omit",
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setProviders(Array.isArray(data) ? data : []);
      setError("");
    } catch {
      setError("No se pudieron cargar los proveedores.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProviders();
  }, [fetchProviders]);

  const openForm = (provider?: Provider) => {
    setFormError("");
    setServiceInput("");
    setForm(
      provider
        ? {
            id: provider.id,
            name: provider.name,
            phone: provider.phone ?? "",
            comments: provider.comments ?? "",
            services: provider.services,
            rating: provider.rating,
          }
        : EMPTY_FORM,
    );
  };

  const commitService = () => {
    if (!form) return;
    setForm({ ...form, services: addService(form.services, serviceInput) });
    setServiceInput("");
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || !form.name.trim()) return;
    setBusy(true);
    setFormError("");
    try {
      const { id, ...fields } = form;
      const res = await fetch(
        `${API_BASE_URL}/providers${id != null ? `/${id}` : ""}`,
        {
          method: id != null ? "PUT" : "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "omit",
          // Incluye el servicio escrito que aún no se agregó a la lista.
          body: JSON.stringify({
            ...fields,
            services: addService(fields.services, serviceInput),
          }),
        },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.detail || "No se pudo guardar el proveedor");
      }
      toast.success("Proveedor guardado correctamente.");
      setForm(null);
      await fetchProviders();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/providers/${toDelete.id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        credentials: "omit",
      });
      if (!res.ok) throw new Error();
      toast.success("Proveedor eliminado.");
      setToDelete(null);
      await fetchProviders();
    } catch {
      toast.error("No se pudo eliminar el proveedor.");
    } finally {
      setBusy(false);
    }
  };

  const term = normalize(search.trim());
  const filtered = providers.filter((p) =>
    normalize([p.name, p.phone, ...p.services].join(" ")).includes(term),
  );

  return (
    <div className="mx-auto max-w-4xl p-6">
      <PageHeader
        title="Proveedores"
        action={
          <Button onClick={() => openForm()}>
            <Plus className="size-4" />
            Agregar proveedor
          </Button>
        }
      />

      <div className="mb-4 space-y-2">
        <Label htmlFor="provider-search">Buscar proveedores</Label>
        <Input
          id="provider-search"
          type="search"
          placeholder="Buscar por nombre, teléfono o servicio"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}

      {loading ? (
        <p className="text-muted-foreground">Cargando proveedores...</p>
      ) : filtered.length === 0 ? (
        !error && (
          <p className="py-8 text-center text-muted-foreground">
            {providers.length === 0
              ? "No hay proveedores registrados"
              : "No se encontraron proveedores para esta búsqueda"}
          </p>
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((provider) => {
            const whatsappUrl = provider.phone
              ? getWhatsAppUrl(provider.phone)
              : null;
            const phone = formatPhone(provider.phone) || provider.phone;
            return (
              <Card key={provider.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-semibold break-words">
                        {provider.name}
                      </h2>
                      {whatsappUrl ? (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-primary hover:underline"
                        >
                          {phone}
                        </a>
                      ) : (
                        phone && <p className="text-sm">{phone}</p>
                      )}
                      <StarRating
                        value={provider.rating ?? 0}
                        readOnly
                        size="sm"
                        className="mt-1"
                      />
                    </div>
                    <div className="flex shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Editar"
                        onClick={() => openForm(provider)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Eliminar"
                        onClick={() => setToDelete(provider)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                  {provider.services.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {provider.services.map((service) => (
                        <Badge key={service} variant="secondary">
                          {service}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {provider.comments && (
                    <p className="text-sm whitespace-pre-wrap text-muted-foreground">
                      {provider.comments}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={form != null}
        onOpenChange={(open) => {
          if (!open && !busy) setForm(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {form?.id != null ? "Editar proveedor" : "Agregar proveedor"}
            </DialogTitle>
          </DialogHeader>
          {form && (
            <form onSubmit={handleSave} className="flex flex-col gap-4">
              {formError && (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="provider-name">Nombre</Label>
                <Input
                  id="provider-name"
                  value={form.name}
                  maxLength={255}
                  required
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-phone">Teléfono</Label>
                <Input
                  id="provider-phone"
                  type="tel"
                  value={form.phone}
                  maxLength={50}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-service">Servicios</Label>
                <div className="flex gap-2">
                  <Input
                    id="provider-service"
                    placeholder="Ej. Alquiler de sillas"
                    value={serviceInput}
                    onChange={(e) => setServiceInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      // Enter agrega el servicio, no envía el formulario.
                      e.preventDefault();
                      commitService();
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={commitService}
                    disabled={!serviceInput.trim()}
                  >
                    Agregar
                  </Button>
                </div>
                {form.services.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {form.services.map((service) => (
                      <Badge key={service} variant="secondary">
                        {service}
                        <button
                          type="button"
                          aria-label={`Quitar ${service}`}
                          className="pointer-events-auto cursor-pointer"
                          onClick={() =>
                            setForm({
                              ...form,
                              services: form.services.filter(
                                (s) => s !== service,
                              ),
                            })
                          }
                        >
                          <X className="size-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label>Calificación</Label>
                <StarRating
                  value={form.rating ?? 0}
                  onChange={(rating) => setForm({ ...form, rating })}
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-comments">Comentarios</Label>
                <Textarea
                  id="provider-comments"
                  value={form.comments}
                  onChange={(e) =>
                    setForm({ ...form, comments: e.target.value })
                  }
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setForm(null)}
                  disabled={busy}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy || !form.name.trim()}>
                  {busy ? "Guardando..." : "Guardar"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={toDelete != null}
        onOpenChange={(open) => {
          if (!open && !busy) setToDelete(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar proveedor</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            ¿Seguro que deseas eliminar «{toDelete?.name}»? Esta acción no se
            puede deshacer.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setToDelete(null)}
              disabled={busy}
            >
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={busy}>
              {busy ? "Eliminando..." : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
