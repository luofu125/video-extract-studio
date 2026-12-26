package com.luofu125.frameglean

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class WorkbenchTest {
    private fun tmp(): File = File(System.getProperty("java.io.tmpdir"), "fg-wb-" + System.nanoTime()).apply { mkdirs() }

    @Test
    fun crud_and_reload() {
        val dir = tmp()
        val wb = Workbench(dir)
        wb.load()

        val v = wb.addViral(Viral(title = "爆款一", author = "张三", like = 1200, copyText = "口播原文"))
        assertEquals("vt_1", v.id)
        assertEquals(1, wb.virals.size)

        wb.updateViral(v.copy(status = "已拆解", conclusion = "结论"))
        assertEquals("已拆解", wb.virals[0].status)

        val m = wb.addMaterial(Material(title = "素材一", note = "备注"))
        assertEquals("mt_1", m.id)
        assertTrue(m.code.matches(Regex("\\d{2}-\\d{1,2}-\\d{1,2}-1")))
        wb.moveMaterial(m.id, +1)
        assertEquals("待剪辑", wb.materials[0].stage)
        wb.moveMaterial(m.id, +1)
        wb.moveMaterial(m.id, +1)
        assertEquals("已发布", wb.materials[0].stage)
        assertTrue(wb.materials[0].publishedAt > 0)
        wb.moveMaterial(m.id, +1) // clamp at last stage
        assertEquals("已发布", wb.materials[0].stage)
        wb.moveMaterial(m.id, -1)
        assertEquals("待发布", wb.materials[0].stage)

        val a = wb.addAccount(Account(name = "对标号", fans = "1.2w"))
        assertEquals("bm_1", a.id)

        // reload from disk
        val wb2 = Workbench(dir)
        wb2.load()
        assertEquals(1, wb2.virals.size)
        assertEquals("爆款一", wb2.virals[0].title)
        assertEquals("已拆解", wb2.virals[0].status)
        assertEquals("结论", wb2.virals[0].conclusion)
        assertEquals(1, wb2.materials.size)
        assertEquals("待发布", wb2.materials[0].stage)
        assertEquals(1, wb2.accounts.size)

        // markdown mirror
        assertTrue(File(dir, "state.json").exists())
        val viralMd = File(dir, "爆款库/vt_1 爆款一.md")
        assertTrue(viralMd.exists())
        assertTrue(viralMd.readText().contains("## 口播原文"))
        assertTrue(File(dir, "素材管理").listFiles()!!.any { it.name.endsWith("素材一.md") })
        assertTrue(File(dir, "对标账号/bm_1 对标号.md").exists())
        assertTrue(File(dir, ".mirror-manifest.json").exists())

        // delete removes mirror file on next save
        wb2.deleteViral("vt_1")
        assertFalse(viralMd.exists())
        assertTrue(wb2.virals.isEmpty())
    }

    @Test
    fun stats_are_computed() {
        val wb = Workbench(tmp())
        wb.load()
        wb.addViral(Viral(title = "a", like = 100))
        wb.addViral(Viral(title = "b", like = 300, status = "已拆解"))
        wb.addViral(Viral(title = "c", like = 200))
        wb.addMaterial(Material(title = "m1", stage = "待拍摄"))
        wb.addMaterial(Material(title = "m2", stage = "已发布", publishedAt = System.currentTimeMillis()))
        val s = wb.stats()
        assertEquals(3, s.viralCount)
        assertEquals(1, s.decomposed)
        assertEquals(33, s.coverage)
        assertEquals(200L, s.avgLike)
        assertEquals("b", s.top3[0].title)
        assertEquals(1, s.byStage["待拍摄"])
        assertEquals(1, s.byStage["已发布"])
        assertEquals(2, s.materialCount)
        assertEquals(1, s.published7)
    }
}
