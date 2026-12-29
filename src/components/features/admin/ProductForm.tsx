"use client";

import { useState, useEffect, useRef } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Uploads } from "@/components/shared/Uploads";
import { toast } from "sonner";
import { categoryService, Category } from "@/services-client/category.service";
import { productService } from "@/services-client/product.service";
import { firstProblem, productSchema } from "@/lib/productSchema";

// Rows are tracked by a local key, so renaming an option or value never breaks the link to it.
interface OptionValue {
  key: number;
  text: string;
}

interface Option {
  key: number;
  name: string;
  values: OptionValue[];
}

interface Variant {
  key: number;
  id?: number; // set only for items already saved
  skuCode: string;
  price: string;
  promoPrice: string;
  stockQty: string;
  originalStock?: number;
  imageUrl: string;
  choices: Record<number, number>; // option key -> value key
}

interface ProductFormProps {
  onSuccess?: () => void;
  initialData?: any;
}

const blankVariant = (key: number): Variant => ({
  key,
  skuCode: "",
  price: "",
  promoPrice: "",
  stockQty: "",
  imageUrl: "",
  choices: {},
});

const toNumber = (text: string) => (text.trim() === "" ? undefined : Number(text));

const filledValues = (option: Option) => option.values.filter((v) => v.text.trim() !== "");

export function ProductForm({ onSuccess, initialData }: ProductFormProps) {
  const [categories, setCategories] = useState<Category[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brand, setBrand] = useState("");

  const [baseImages, setBaseImages] = useState<string[]>([]);

  const [options, setOptions] = useState<Option[]>([]);
  const [variants, setVariants] = useState<Variant[]>([blankVariant(0)]);

  const [submitting, setSubmitting] = useState(false);

  const lastKey = useRef(0);
  const nextKey = () => ++lastKey.current;

  // Load categories
  useEffect(() => {
    categoryService.list().then((data: any) => {
      setCategories(data || []);
    });
  }, []);

  // Initialize from initialData if editing
  useEffect(() => {
    if (!initialData) return;

    setName(initialData.name || "");
    setDescription(initialData.description || "");
    setBrand(initialData.brand || "");
    setCategoryId(initialData.category_id ? String(initialData.category_id) : "");
    setBaseImages(initialData.base_images || []);

    const links = new Map<number, [number, number]>(); // stored value id -> [option key, value key]
    const loadedOptions: Option[] = (initialData.option_types || []).map((type: any) => {
      const optionKey = nextKey();
      return {
        key: optionKey,
        name: type.name,
        values: (type.option_values || []).map((value: any) => {
          const valueKey = nextKey();
          links.set(value.id, [optionKey, valueKey]);
          return { key: valueKey, text: value.value };
        }),
      };
    });

    const loadedVariants: Variant[] = (initialData.variants || []).map((v: any) => ({
      key: nextKey(),
      id: v.id,
      skuCode: v.sku_code || "",
      price: String(v.price ?? ""),
      promoPrice: String(v.promo_price ?? ""),
      stockQty: String(v.stock_qty ?? 0),
      originalStock: v.stock_qty ?? 0,
      imageUrl: v.image_url || "",
      choices: Object.fromEntries(
        (v.variant_option_values || []).flatMap((link: any) => {
          const found = links.get(link.option_value_id);
          return found ? [found] : [];
        })
      ),
    }));

    setOptions(loadedOptions);
    setVariants(loadedVariants.length ? loadedVariants : [blankVariant(nextKey())]);
  }, [initialData]);

  // Base Images
  const addBaseImage = (url: string) => setBaseImages((current) => [...current, url]);

  const removeBaseImage = (index: number) => setBaseImages((current) => current.filter((_, i) => i !== index));

  // Options
  const changeOption = (key: number, change: (option: Option) => Option) =>
    setOptions((current) => current.map((o) => (o.key === key ? change(o) : o)));

  const addOptionType = () =>
    setOptions((current) => [...current, { key: nextKey(), name: "", values: [{ key: nextKey(), text: "" }] }]);

  const removeOptionType = (key: number) => {
    setOptions((current) => current.filter((o) => o.key !== key));
    setVariants((current) => (current.length ? current : [blankVariant(nextKey())]));
  };

  const addOptionValue = (optionKey: number) =>
    changeOption(optionKey, (o) => ({ ...o, values: [...o.values, { key: nextKey(), text: "" }] }));

  const updateOptionValue = (optionKey: number, valueKey: number, text: string) =>
    changeOption(optionKey, (o) => ({ ...o, values: o.values.map((v) => (v.key === valueKey ? { ...v, text } : v)) }));

  const removeOptionValue = (optionKey: number, valueKey: number) =>
    changeOption(optionKey, (o) => ({ ...o, values: o.values.filter((v) => v.key !== valueKey) }));

  // Variants
  const changeVariant = (key: number, change: Partial<Variant>) =>
    setVariants((current) => current.map((v) => (v.key === key ? { ...v, ...change } : v)));

  const addVariant = () => {
    const usable = options.filter((o) => o.name.trim() && filledValues(o).length);

    // Suggest the first combination that no row uses yet, and copy the last row's prices
    let combinations: Record<number, number>[] = [{}];
    for (const option of usable) {
      combinations = combinations.flatMap((c) => filledValues(option).map((v) => ({ ...c, [option.key]: v.key })));
    }
    const free = combinations.find((c) => !variants.some((v) => usable.every((o) => v.choices[o.key] === c[o.key])));
    if (!free) {
      toast.error("Every combination already has a row. Add a new option value first.");
      return;
    }

    const last = variants[variants.length - 1];
    setVariants([
      ...variants,
      { ...blankVariant(nextKey()), price: last?.price ?? "", promoPrice: last?.promoPrice ?? "", choices: free },
    ]);
  };

  const removeVariant = (key: number) => setVariants((current) => current.filter((v) => v.key !== key));

  // Without options the product is a single item with one price and stock
  const rows = options.length ? variants : variants.slice(0, 1);

  const handleSubmit = async () => {
    // An option card that was added and left untouched is ignored
    const used = options.filter((o) => o.name.trim() || filledValues(o).length);

    const payload = {
      product: {
        name: name.trim(),
        description: description.trim() || null,
        brand: brand.trim() || null,
        category_id: toNumber(categoryId),
        base_images: baseImages,
      },
      optionTypes: used.map((o) => ({ name: o.name.trim(), values: filledValues(o).map((v) => v.text.trim()) })),
      variants: (used.length ? variants : variants.slice(0, 1)).map((v) => ({
        id: v.id,
        sku_code: v.skuCode.trim(),
        price: toNumber(v.price),
        promo_price: toNumber(v.promoPrice) ?? null,
        stock_qty: toNumber(v.stockQty),
        original_stock_qty: v.originalStock,
        image_url: v.imageUrl.trim() || null,
        options: Object.fromEntries(
          used.flatMap((o) => {
            const value = o.values.find((item) => item.key === v.choices[o.key]);
            return value ? [[o.name.trim(), value.text.trim()]] : [];
          })
        ),
      })),
    };

    const checked = productSchema.safeParse(payload);
    if (!checked.success) {
      toast.error(firstProblem(checked.error));
      return;
    }

    setSubmitting(true);
    try {
      if (initialData?.id) {
        await productService.updateAdmin(initialData.id, checked.data);
        toast.success("Product updated successfully!");
      } else {
        await productService.createAdmin(checked.data);
        toast.success("Product created successfully!");
      }
      onSuccess?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to save product.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* BASIC INFORMATION */}
      <Card>
        <CardHeader>
          <CardTitle>Basic Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="productName">Product Name</Label>
            <Input
              id="productName"
              placeholder="Example: Nike T-Shirt"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Enter product description"
              className="min-h-[100px]"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="categoryId">Category</Label>
              <Select key={`cat-${categoryId}-${categories.length}`} value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger id="categoryId">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id.toString()}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="brand">Brand</Label>
              <Input
                id="brand"
                placeholder="Example: Nike"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* BASE IMAGES */}
      <Card>
        <CardHeader>
          <CardTitle>Product Images</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {baseImages.map((url, index) => (
              <div key={index} className="relative group rounded-md overflow-hidden border">
                <img
                  src={url}
                  alt={`Base image ${index + 1}`}
                  className="w-full h-32 object-cover"
                />
                <Button
                  variant="destructive"
                  size="icon"
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8"
                  onClick={() => removeBaseImage(index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Uploads
              onUploadSuccess={addBaseImage}
              className="w-full h-32"
            />
          </div>
        </CardContent>
      </Card>

      {/* OPTIONS */}
      <Card>
        <CardHeader>
          <CardTitle>Product Options</CardTitle>
          <CardDescription>
            Only for products sold in several colours, designs or sizes. Example: Color → Black, White
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            {options.map((option) => (
              <div key={option.key} className="border p-4 rounded-md space-y-4 bg-muted/20">
                <div className="flex items-center gap-4">
                  <Input
                    placeholder="Option name: Color"
                    value={option.name}
                    onChange={(e) => changeOption(option.key, (o) => ({ ...o, name: e.target.value }))}
                    className="flex-1 font-semibold"
                  />
                  <Button type="button" variant="destructive" size="icon" aria-label="Remove option" onClick={() => removeOptionType(option.key)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

                <div className="space-y-3 pl-4 border-l-2">
                  {option.values.map((value) => (
                    <div key={value.key} className="flex items-center gap-3">
                      <Input
                        placeholder="Example: Black"
                        value={value.text}
                        onChange={(e) => updateOptionValue(option.key, value.key, e.target.value)}
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove value"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => removeOptionValue(option.key, value.key)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}

                  <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => addOptionValue(option.key)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Value
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <Button type="button" variant="secondary" onClick={addOptionType} disabled={options.length >= 3}>
            <Plus className="h-4 w-4 mr-2" />
            Add Option
          </Button>
        </CardContent>
      </Card>

      {/* PRICE AND STOCK */}
      <Card>
        <CardHeader>
          <CardTitle>{options.length ? "Product Variants" : "Price and Stock"}</CardTitle>
          <CardDescription>
            {options.length ? "One row for each choice a customer can buy." : "This product is sold as a single item."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-6">
            {rows.map((variant, index) => (
              <div key={variant.key} className="border p-4 rounded-md space-y-6">
                {options.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {options.map((option) => (
                      <div key={option.key} className="space-y-2">
                        <Label>{option.name || "Option"}</Label>
                        <Select
                          value={variant.choices[option.key] ? String(variant.choices[option.key]) : ""}
                          onValueChange={(val) =>
                            changeVariant(variant.key, { choices: { ...variant.choices, [option.key]: Number(val) } })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={`Select ${option.name || "value"}`} />
                          </SelectTrigger>
                          <SelectContent>
                            {filledValues(option).map((value) => (
                              <SelectItem key={value.key} value={String(value.key)}>
                                {value.text}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor={`price-${variant.key}`}>Price (Rs)</Label>
                    <Input
                      id={`price-${variant.key}`}
                      type="number"
                      min="1"
                      placeholder="1400"
                      value={variant.price}
                      onChange={(e) => changeVariant(variant.key, { price: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`promo-${variant.key}`}>Promo Price</Label>
                    <Input
                      id={`promo-${variant.key}`}
                      type="number"
                      min="1"
                      placeholder="Optional"
                      value={variant.promoPrice}
                      onChange={(e) => changeVariant(variant.key, { promoPrice: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`stock-${variant.key}`}>Stock Quantity</Label>
                    <Input
                      id={`stock-${variant.key}`}
                      type="number"
                      min="0"
                      placeholder="0"
                      value={variant.stockQty}
                      onChange={(e) => changeVariant(variant.key, { stockQty: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`sku-${variant.key}`}>Item Code (SKU)</Label>
                    <Input
                      id={`sku-${variant.key}`}
                      placeholder="Created automatically"
                      value={variant.skuCode}
                      onChange={(e) => changeVariant(variant.key, { skuCode: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>{options.length ? "Variant Image" : "Item Image (optional)"}</Label>
                  <div className="flex items-center gap-4">
                    {variant.imageUrl ? (
                      <div className="relative group w-20 h-20 rounded-md overflow-hidden border shrink-0">
                        <img src={variant.imageUrl} alt="Variant image" className="w-full h-full object-cover" />
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon"
                          aria-label="Remove image"
                          className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity h-6 w-6"
                          onClick={() => changeVariant(variant.key, { imageUrl: "" })}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : (
                      <Uploads
                        onUploadSuccess={(url) => changeVariant(variant.key, { imageUrl: url })}
                        className="w-20 h-20 shrink-0"
                      />
                    )}
                    <Input
                      placeholder="Or paste Image URL here"
                      value={variant.imageUrl}
                      onChange={(e) => changeVariant(variant.key, { imageUrl: e.target.value })}
                      className="flex-1"
                    />
                  </div>
                </div>

                {options.length > 0 && (
                  <div className="flex items-center justify-between pt-2 border-t mt-4">
                    <span className="text-xs text-muted-foreground">Item {index + 1}</span>
                    <Button type="button" variant="destructive" onClick={() => removeVariant(variant.key)}>
                      Remove Variant
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {options.length > 0 && (
            <Button type="button" variant="secondary" onClick={addVariant}>
              <Plus className="h-4 w-4 mr-2" />
              Add Variant
            </Button>
          )}
        </CardContent>
      </Card>

      {/* SUBMIT */}
      <div className="flex justify-end">
        <Button size="lg" onClick={handleSubmit} disabled={submitting}>
          {submitting ? "Saving Product..." : initialData?.id ? "Update Product" : "Create Product"}
        </Button>
      </div>
    </div>
  );
}
