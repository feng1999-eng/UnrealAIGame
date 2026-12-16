"""Niagara CPU emitters. All layers use a shared 4.8 s normalized lifetime."""


async def author(ns):
    for mat,order in [("Lollipop",1),("Treats",1),("Confetti",1),("Rubble",1),
                      ("Spirals",4),("Downstroke",6),("Shards",7),("Cracks",0),
                      ("Vortex",3),("Flash",5)]:
        await ns.emit(mat,mat,4.8,burst=1,order=order)

    # Preserve the particle-to-texel association across seeks and loop boundaries.
    for mat,count,order in [("Shadow",26,-1),("Halo",60,2),("Glint",460,15)]:
        await ns.emit(mat,mat,4.8,burst=count,order=order,
                      spawn=dict(MaterialRandom="Particles.UniqueID * 0.001953125"))
