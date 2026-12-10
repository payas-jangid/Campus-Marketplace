import { prisma } from "../config/db.js";
import { type AuthenticatedRequest } from "../middleware/auth.js";
import { type Response } from "express";
import { invalidateCachePattern } from "../utils/cacheInvalidator.js";

const VALID_STATUSES = ["AVAILABLE", "NEGOTIATING", "SOLD"] as const;
type ValidStatus = (typeof VALID_STATUSES)[number];

function isValidStatus(value: unknown): value is ValidStatus {
  return (
    typeof value === "string" &&
    (VALID_STATUSES as readonly string[]).includes(value)
  );
}

const itemSummaryInclude = {
  category: true,
  seller: {
    select: { id: true, name: true, avatarUrl: true, createdAt: true },
  },
  _count: {
    select: { chats: true },
  },
};

export const getItem = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { categorySlug, search, status, sort, minPrice, maxPrice } =
      req.query;

    const whereClause: Record<string, any> = {};

    if (categorySlug && String(categorySlug) !== "all") {
      whereClause.category = { slug: String(categorySlug) };
    }

    if (status && String(status) !== "ALL") {
      if (isValidStatus(String(status))) {
        whereClause.status = String(status);
      } else {
        return res.status(400).json({ error: "Invalid item status filter" });
      }
    } else if (!status) {
      whereClause.status = { in: ["AVAILABLE", "NEGOTIATING"] };
    }

    if (search && String(search).trim()) {
      const term = String(search).trim();
      whereClause.OR = [
        { title: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
      ];
    }

    const parsedMin = minPrice !== undefined ? Number(minPrice) : NaN;
    const parsedMax = maxPrice !== undefined ? Number(maxPrice) : NaN;
    if (Number.isFinite(parsedMin) || Number.isFinite(parsedMax)) {
      whereClause.price = {};
      if (Number.isFinite(parsedMin) && parsedMin >= 0) {
        whereClause.price.gte = parsedMin;
      }
      if (Number.isFinite(parsedMax) && parsedMax >= 0) {
        whereClause.price.lte = parsedMax;
      }
    }

    let orderBy: Record<string, "asc" | "desc"> = { createdAt: "desc" };
    if (sort === "price_asc") {
      orderBy = { price: "asc" };
    } else if (sort === "price_desc") {
      orderBy = { price: "desc" };
    }

    const items = await prisma.item.findMany({
      where: whereClause,
      include: itemSummaryInclude,
      orderBy,
    });

    return res.json(items);
  } catch (error) {
    console.error("getItems Error:", error);
    return res.status(500).json({ error: "Failed to fetch items" });
  }
};

export const getItemById = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const itemId = Array.isArray(id) ? id[0] : id;
    if (!itemId) {
      return res.status(400).json({ error: "Item ID is required" });
    }

    const item = await prisma.item.findUnique({
      where: { id: itemId },
      include: {
        category: true,
        seller: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            email: true,
            createdAt: true,
            _count: {
              select: { items: true },
            },
          },
        },
        _count: {
          select: { chats: true },
        },
      },
    });

    if (!item) {
      return res.status(404).json({ error: "Item not found" });
    }

    return res.json(item);
  } catch (error) {
    console.error("getItemById Error:", error);
    return res.status(500).json({ error: "Failed to fetch item details" });
  }
};

export const createItem = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { title, description, price, categoryId } = req.body;

    const cleanTitle = typeof title === "string" ? title.trim() : "";
    const cleanDescription =
      typeof description === "string" ? description.trim() : "";
    const parsedPrice = Number(price);

    if (!cleanTitle || !categoryId || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return res.status(400).json({
        error: "Valid title, positive price, and category are required",
      });
    }

    if (cleanTitle.length > 120) {
      return res
        .status(400)
        .json({ error: "Title must be 120 characters or fewer" });
    }

    if (!req.user?.id) {
      return res
        .status(401)
        .json({ error: "User identity missing from request" });
    }

    const category = await prisma.category.findUnique({
      where: { id: String(categoryId) },
      select: { id: true },
    });

    if (!category) {
      return res.status(400).json({ error: "Selected category does not exist" });
    }

    const files = req.files as Express.Multer.File[] | undefined;
    const images =
      files && Array.isArray(files) ? files.map((file) => file.path) : [];

    const newItem = await prisma.item.create({
      data: {
        title: cleanTitle,
        description: cleanDescription,
        price: parsedPrice,
        images,
        categoryId: category.id,
        sellerId: req.user.id,
        status: "AVAILABLE",
      },
      include: itemSummaryInclude,
    });

    await invalidateCachePattern("cache:/api/items*");

    return res.status(201).json(newItem);
  } catch (error) {
    console.error("createItem Error:", error);
    return res.status(500).json({ error: "Failed to create item listing" });
  }
};

export const updateItem = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      return res.status(400).json({ error: "Item ID is required" });
    }

    const userId = req.user?.id as string | undefined;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const existingItem = await prisma.item.findUnique({ where: { id } });
    if (!existingItem) {
      return res.status(404).json({ error: "Item not found" });
    }

    if (existingItem.sellerId !== userId) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const { title, description, price, categoryId, status, existingImages } =
      req.body;

    const updateData: Record<string, any> = {};

    if (title !== undefined) {
      const cleanTitle = typeof title === "string" ? title.trim() : "";
      if (!cleanTitle || cleanTitle.length > 120) {
        return res.status(400).json({
          error: "Title must be between 1 and 120 characters",
        });
      }
      updateData.title = cleanTitle;
    }

    if (description !== undefined) {
      updateData.description =
        typeof description === "string" ? description.trim() : "";
    }

    if (price !== undefined) {
      const parsedPrice = Number(price);
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        return res
          .status(400)
          .json({ error: "Price must be a valid positive number" });
      }
      updateData.price = parsedPrice;
    }

    if (categoryId !== undefined) {
      const category = await prisma.category.findUnique({
        where: { id: String(categoryId) },
        select: { id: true },
      });
      if (!category) {
        return res
          .status(400)
          .json({ error: "Selected category does not exist" });
      }
      updateData.categoryId = category.id;
    }

    if (status !== undefined) {
      if (!isValidStatus(status)) {
        return res.status(400).json({ error: "Invalid status value" });
      }
      updateData.status = status;
    }

    const files = req.files as Express.Multer.File[] | undefined;
    const uploadedImages =
      files && Array.isArray(files) ? files.map((file) => file.path) : [];

    if (existingImages !== undefined || uploadedImages.length > 0) {
      let retained: string[] = existingItem.images;
      if (existingImages !== undefined) {
        try {
          const parsed =
            typeof existingImages === "string"
              ? JSON.parse(existingImages)
              : existingImages;
          if (Array.isArray(parsed)) {
            retained = parsed.filter(
              (url): url is string =>
                typeof url === "string" && url.trim().length > 0,
            );
          }
        } catch {
          return res
            .status(400)
            .json({ error: "Invalid existingImages format" });
        }
      }
      updateData.images = [...retained, ...uploadedImages].slice(0, 5);
    }

    const updatedItem = await prisma.item.update({
      where: { id },
      data: updateData,
      include: itemSummaryInclude,
    });

    await invalidateCachePattern("cache:/api/items*");

    return res.status(200).json(updatedItem);
  } catch (error) {
    console.error("updateItem Error:", error);
    return res.status(500).json({ error: "Failed to update listing" });
  }
};

export const getCategories = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: {
        name: "asc",
      },
      include: {
        _count: {
          select: {
            items: {
              where: { status: { in: ["AVAILABLE", "NEGOTIATING"] } },
            },
          },
        },
      },
    });

    return res.json(categories);
  } catch (error) {
    console.error("getCategories Error:", error);
    return res.status(500).json({ error: "Failed to fetch categories" });
  }
};

export const getSellerItems = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const user = req.user as { id: string };
    const { status } = req.query;

    const whereClause: Record<string, any> = {
      sellerId: user.id,
    };

    if (status && String(status) !== "ALL") {
      if (!isValidStatus(String(status))) {
        return res.status(400).json({ error: "Invalid status filter" });
      }
      whereClause.status = String(status);
    }

    const items = await prisma.item.findMany({
      where: whereClause,
      include: {
        category: true,
        _count: {
          select: { chats: true },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
    return res.status(200).json(items);
  } catch (error) {
    console.error("Error fetching seller items:", error);
    return res.status(500).json({ error: "Failed to fetch your listings" });
  }
};

export const updateItemStatus = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  try {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) return res.status(400).json({ error: "Item ID is required" });

    const { status } = req.body;
    if (!isValidStatus(status)) {
      return res.status(400).json({
        error: "Status must be AVAILABLE, NEGOTIATING, or SOLD",
      });
    }

    const userId = (req.user as { id: string }).id;
    const item = await prisma.item.findUnique({ where: { id } });
    if (!item) return res.status(404).json({ error: "Item not found" });
    if (item.sellerId !== userId) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const updatedItem = await prisma.item.update({
      where: { id },
      data: { status },
      include: itemSummaryInclude,
    });

    await invalidateCachePattern("cache:/api/items*");

    return res.status(200).json(updatedItem);
  } catch (error) {
    console.error("Error updating status:", error);
    return res.status(500).json({ error: "Failed to update status" });
  }
};

export const deleteItem = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) return res.status(400).json({ error: "Item ID is required" });

    const userId = (req.user as { id: string }).id;
    const item = await prisma.item.findUnique({ where: { id } });
    if (!item) return res.status(404).json({ error: "Item not found" });
    if (item.sellerId !== userId) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    await prisma.item.delete({ where: { id } });

    await invalidateCachePattern("cache:/api/items*");

    return res.status(200).json({ message: "Item deleted successfully" });
  } catch (error) {
    console.error("Error deleting item:", error);
    return res.status(500).json({ error: "Failed to delete item" });
  }
};
