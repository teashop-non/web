import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireEditorPage } from "@/lib/auth";
import { getDrinkDetail, getIngredientLibrary, getMarkets, getSweetnessLevels } from "@/lib/queries/catalog";
import { getBrandSeriesOptions } from "@/lib/queries/edit";
import { signMediaUrls } from "@/lib/storage.server";
import { DrinkForm } from "../drink-form";
import { DrinkImageUpload } from "../image-upload";
import { RecipeEditor } from "../recipe-editor";
import { LaunchesEditor } from "../launches-editor";
import { AssetsEditor } from "../assets-editor";

export default async function EditDrinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // 權限檢查和資料查詢同時進行 (不是編輯者會被導走，查到的資料本來就是登入者可讀的)
  const [, { drink }, library] = await Promise.all([requireEditorPage(), getDrinkDetail(id), getIngredientLibrary()]);
  const brand = drink.series.sections.brands;
  const [options, markets, levels, urls] = await Promise.all([
    getBrandSeriesOptions(brand.id),
    getMarkets(brand.id),
    getSweetnessLevels(brand.id),
    signMediaUrls([drink.image_path, ...drink.assets.map((a) => a.storage_path)]),
  ]);

  const { series, recipes, launches, assets, ...base } = drink;

  // 原料 chip 只列這個品牌的 + 兩品牌共用的；劑量表已經用到的原料一定保留
  const usedIds = new Set(recipes.flatMap((r) => r.recipe_items.map((it) => it.ingredient_id)));
  const brandLibrary = {
    ...library,
    ingredients: library.ingredients.filter((i) => !i.brand_id || i.brand_id === brand.id || usedIds.has(i.id)),
  };

  return (
    <Shell brandSlug={brand.slug} tab="edit">
      <BackLink href={`/edit/series/${series.id}`} label={series.name} />
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link> / <Link href={`/edit/series/${series.id}`}>{series.name}</Link> / {drink.name}
      </div>
      <DrinkForm initial={base} seriesLines={options} brandSlug={brand.slug} cancelHref={`/edit/series/${series.id}`} />
      <DrinkImageUpload drinkId={drink.id} url={drink.image_path ? urls[drink.image_path] ?? null : null} />
      <RecipeEditor
        drinkId={drink.id}
        brandId={brand.id}
        cupSizes={brand.cup_sizes}
        levels={levels}
        recipes={recipes.map(({ tea: _t, sugar: _s, region: _g, recipe_items, ...r }) => ({
          ...r,
          recipe_items: recipe_items.map(({ ingredients: _i, units: _u, ...it }) => it),
        }))}
        library={brandLibrary}
        markets={markets}
      />
      <LaunchesEditor
        drinkId={drink.id}
        launches={launches.map(({ markets: _m, sales_stats: _s, ...l }) => l)}
        markets={markets}
      />
      <AssetsEditor drinkId={drink.id} assets={assets} urls={urls} />
    </Shell>
  );
}
